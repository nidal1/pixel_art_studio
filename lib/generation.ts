import {
  CHARACTER_PALETTES,
  CHARACTER_SIZES,
  type CharacterPalette,
  type CharacterSize,
} from "@/lib/character-options";
import { CREDITS } from "@/lib/credits";
import { isPixelLabConfigured, PIXELLAB_MODEL } from "@/lib/pixellab-config";
import {
  generatePixelArt,
  PixelLabError,
  type PixelLabUsage,
} from "@/lib/pixellab";
import { postProcessPng } from "@/lib/post-process";
import { prisma } from "@/lib/prisma";

// Re-exported so existing server-side imports keep working; the shared option
// lists live in `lib/character-options.ts` because the client form needs them
// without pulling Prisma or the PixelLab client into the browser bundle.
export { CHARACTER_PALETTES, CHARACTER_SIZES };
export type { CharacterPalette, CharacterSize };

/**
 * Stand-in sprite used when no image provider is configured.
 *
 * Lives in `public/`, which Next serves verbatim from the site root. (Files
 * under `app/` are route modules, not static assets, so an `app/*.svg` was never
 * reachable over HTTP - that is what made the mock image 404.)
 */
export const PLACEHOLDER_SPRITE = "/placeholder-sprite.svg";

/** The only message the API returns when a paid provider call fails. */
export const GENERATION_FAILED_MESSAGE =
  "Image generation failed, credits not charged";

/** The message when the pipeline cannot turn the provider image into a sprite. */
export const POST_PROCESS_FAILED_MESSAGE =
  "Image processing failed, credits not charged";

export type ImageProvider = "pixellab" | "mock";

export type GenerationResult = {
  imageUrl: string;
  creditsLeft: number;
  characterId: string;
  generationId: string;
  assetId: string;
  projectId: string;
  projectName: string;
  size: CharacterSize;
  palette: CharacterPalette;
  provider: ImageProvider;
  /** PixelLab billing for this call, when the API reports it. Never a secret. */
  providerUsage?: PixelLabUsage;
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
 * Produce the final sprite BEFORE any database write, so a provider or
 * post-processing failure costs the user nothing: no credit decrement and no
 * Generation / Character / Asset rows.
 *
 * With PIXELLAB_API_KEY set the sprite comes from PixFlux, then goes through
 * `lib/post-process.ts`: nearest-neighbour resize to the exact requested size
 * (a 16 request is generated at 32 by the API and downscaled here), optional
 * palette quantisation, alpha preserved. The result is stored as a data URL
 * (MVP storage - no object store yet).
 *
 * Without a key the mock sprite is used. It is an SVG placeholder, not a
 * bitmap, so it skips raster post-processing and is stored exactly as before.
 */
async function createImage(input: {
  prompt: string;
  size: CharacterSize;
  palette: CharacterPalette;
}): Promise<{
  imageUrl: string;
  provider: ImageProvider;
  model: string;
  providerUsage?: PixelLabUsage;
}> {
  if (!isPixelLabConfigured()) {
    return { imageUrl: PLACEHOLDER_SPRITE, provider: "mock", model: "mock" };
  }

  let image: Awaited<ReturnType<typeof generatePixelArt>>;
  try {
    image = await generatePixelArt({
      prompt: input.prompt,
      size: input.size,
      palette: input.palette,
    });
  } catch (error) {
    if (error instanceof PixelLabError) {
      // Kind + status only: never the key, never the prompt, never the body.
      console.error(
        `PixelLab generation failed: ${error.kind}${error.status ? ` (${error.status})` : ""}`,
      );
      throw new GenerationError(502, GENERATION_FAILED_MESSAGE);
    }
    throw error;
  }

  let png: Buffer;
  try {
    const processed = await postProcessPng(
      { base64: image.imageBase64, mimeType: image.mimeType },
      { size: input.size, palette: input.palette },
    );
    png = processed.png;
  } catch (error) {
    console.error(
      `Post-processing failed: ${error instanceof Error ? error.name : "UnknownError"}`,
    );
    throw new GenerationError(500, POST_PROCESS_FAILED_MESSAGE);
  }

  return {
    imageUrl: `data:image/png;base64,${png.toString("base64")}`,
    provider: "pixellab",
    model: PIXELLAB_MODEL,
    ...(image.usage ? { providerUsage: image.usage } : {}),
  };
}

/**
 * Generate a character: one credit, one Generation + Character + Asset row, and
 * either a real PixFlux sprite or the mock. Credits are charged only after the
 * image exists, inside the same transaction that writes the rows.
 */
export async function generateCharacter(input: {
  prompt: string;
  size: CharacterSize;
  palette: CharacterPalette;
  projectId?: string;
}): Promise<GenerationResult> {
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

  // Paid provider call first: if it throws, nothing has been charged or written.
  const image = await createImage({
    prompt,
    size: input.size,
    palette: input.palette,
  });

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
        model: image.model,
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
        imageUrl: image.imageUrl,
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
      provider: image.provider,
      ...(image.providerUsage ? { providerUsage: image.providerUsage } : {}),
    };
  });
}
