import { CREDITS } from "@/lib/credits";
import { prisma } from "@/lib/prisma";

/** Character sizes the mock generator accepts (pixels). */
export const CHARACTER_SIZES = [16, 32, 64] as const;

/** Palettes the mock generator accepts. Stored as plain strings in SQLite. */
export const CHARACTER_PALETTES = ["PICO-8", "SWEETIE-16", "Custom"] as const;

export type CharacterSize = (typeof CHARACTER_SIZES)[number];
export type CharacterPalette = (typeof CHARACTER_PALETTES)[number];

/**
 * Stand-in sprite until a real image pipeline exists.
 *
 * Lives in `public/`, which Next serves verbatim from the site root. (Files
 * under `app/` are route modules, not static assets, so an `app/*.svg` was never
 * reachable over HTTP - that is what made the mock image 404.)
 */
export const PLACEHOLDER_SPRITE = "/placeholder-sprite.svg";

export type MockGenerationResult = {
  imageUrl: string;
  creditsLeft: number;
  characterId: string;
  generationId: string;
  assetId: string;
  projectId: string;
  projectName: string;
  size: CharacterSize;
  palette: CharacterPalette;
};

export class GenerationError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "GenerationError";
    this.status = status;
  }
}

/**
 * Resolve the caller. Auth isn't wired up yet, so everything runs as the seeded
 * dev user. Swap this for `getSession()` + a user lookup later — the rest of
 * the flow does not need to change.
 */
async function getDevUser() {
  const user = await prisma.user.findUnique({
    where: { email: CREDITS.devUserEmail },
  });

  if (!user) {
    throw new GenerationError(
      503,
      "Database not seeded. Run `npx prisma db seed` first.",
    );
  }

  return user;
}

async function resolveProjectId(userId: string, projectId?: string) {
  if (projectId) {
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId },
    });
    if (!project) {
      throw new GenerationError(404, `Project "${projectId}" not found.`);
    }
    return project;
  }

  // Fall back to the user's most recent project so the API works without an id.
  const project = await prisma.project.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  if (!project) {
    throw new GenerationError(
      400,
      "No project found for this user. Create a project first.",
    );
  }
  return project;
}

/**
 * Mock character generation: charges one credit, records the generation, and
 * stores the returned sprite as an asset linked to a new character. No AI call.
 */
export async function generateMockCharacter(input: {
  prompt: string;
  size: CharacterSize;
  palette: CharacterPalette;
  projectId?: string;
}): Promise<MockGenerationResult> {
  const prompt = input.prompt.trim();
  if (!prompt) throw new GenerationError(400, "Prompt is required.");
  if (prompt.length > 1000) {
    throw new GenerationError(400, "Prompt must be 1000 characters or less.");
  }

  const user = await getDevUser();
  if (user.credits < CREDITS.generationCost) {
    throw new GenerationError(402, "Not enough credits.");
  }

  const project = await resolveProjectId(user.id, input.projectId);

  // Placeholder UI has no character name field; derive a short one from the prompt.
  const name = prompt.split(/\s+/).slice(0, 4).join(" ").slice(0, 60);

  return prisma.$transaction(async (tx) => {
    // Guarded decrement: the WHERE clause re-checks the balance atomically, so
    // two concurrent requests can never take the account negative. (Also
    // portable to Postgres, unlike an unconditional update.)
    const charged = await tx.user.updateMany({
      where: {
        id: user.id,
        credits: { gte: CREDITS.generationCost },
      },
      data: { credits: { decrement: CREDITS.generationCost } },
    });

    if (charged.count === 0) {
      throw new GenerationError(402, "Not enough credits.");
    }

    const updatedUser = await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { credits: true },
    });

    const generation = await tx.generation.create({
      data: {
        prompt,
        model: "mock",
        cost: CREDITS.generationCost,
        status: "done",
      },
    });

    const character = await tx.character.create({
      data: {
        name,
        prompt,
        size: input.size,
        palette: input.palette,
        projectId: project.id,
      },
    });

    const asset = await tx.asset.create({
      data: {
        type: "character",
        imageUrl: PLACEHOLDER_SPRITE,
        characterId: character.id,
      },
    });

    return {
      imageUrl: asset.imageUrl,
      creditsLeft: updatedUser.credits,
      characterId: character.id,
      generationId: generation.id,
      assetId: asset.id,
      projectId: project.id,
      projectName: project.name,
      size: input.size,
      palette: input.palette,
    };
  });
}
