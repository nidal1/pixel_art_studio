import {
  ANIMATION_ACTION_PROMPTS,
  ANIMATION_DIRECTION,
  ANIMATION_FRAME_COUNT,
  ANIMATION_FPS_OPTIONS,
  DEFAULT_ANIMATION_FPS,
  createMockAnimationFrames,
  isAnimationAction,
  isAnimationFps,
  type AnimationAction,
  type AnimationFps,
  type MockAnimationFrame,
} from "@/lib/animation-options";
import { CREDITS } from "@/lib/credits";
import { prisma } from "@/lib/prisma";

/**
 * Animation generation service - SERVER ONLY.
 *
 * Slice 0 is MOCK ONLY: every call returns 4 `{ type: "mock", index }`
 * descriptors pointing at the existing `/placeholder-sprite.svg`. No sharp
 * rasterisation, no PixelLab request - even when PIXELLAB_API_KEY is set.
 *
 * TODO (Slice 1): call PixelLab `POST /animate-with-text-v3` with the source
 * asset PNG and `ANIMATION_ACTION_PROMPTS[action]`, poll the background job,
 * post-process the frames, then persist the real PNG frame descriptors. The
 * app credit cost stays 2 and is still charged only inside the transaction
 * after frames exist.
 */

export type AnimationProvider = "mock";
export const MOCK_ANIMATION_MODEL = "mock";

export type AnimationResult = {
  animationId: string;
  generationId: string;
  sourceAssetId: string;
  characterId: string;
  action: AnimationAction;
  frameCount: number;
  fps: AnimationFps;
  direction: string;
  size: number;
  palette: string;
  provider: AnimationProvider;
  model: typeof MOCK_ANIMATION_MODEL;
  frames: MockAnimationFrame[];
  creditsLeft: number;
};

export class AnimationError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "AnimationError";
    this.status = status;
  }
}

export async function generateAnimation(input: {
  action: string;
  fps?: number;
  sourceAssetId?: string;
}): Promise<AnimationResult> {
  if (!isAnimationAction(input.action)) {
    throw new AnimationError(
      400,
      "`action` must be one of idle, walk, run, attack.",
    );
  }
  const action = input.action;

  const fps =
    input.fps === undefined ? DEFAULT_ANIMATION_FPS : (input.fps as number);
  if (!isAnimationFps(fps)) {
    throw new AnimationError(
      400,
      `\`fps\` must be one of ${ANIMATION_FPS_OPTIONS.join(", ")}.`,
    );
  }

  if (
    input.sourceAssetId !== undefined &&
    (typeof input.sourceAssetId !== "string" ||
      input.sourceAssetId.trim().length === 0)
  ) {
    throw new AnimationError(
      400,
      "`sourceAssetId` must be a non-empty string when provided.",
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: CREDITS.devUserEmail },
  });
  if (!user) {
    throw new AnimationError(
      503,
      "Database not seeded. Run `npx prisma db seed` first.",
    );
  }

  if (user.credits < CREDITS.animationCost) {
    throw new AnimationError(402, "Not enough credits.");
  }

  const sourceSelect = {
    id: true,
    imageUrl: true,
    characterId: true,
    character: { select: { id: true, size: true, palette: true } },
  } as const;

  const sourceAsset =
    typeof input.sourceAssetId === "string"
      ? await prisma.asset.findFirst({
          where: {
            id: input.sourceAssetId,
            character: { project: { user: { email: CREDITS.devUserEmail } } },
          },
          select: sourceSelect,
        })
      : await prisma.asset.findFirst({
          where: {
            character: { project: { user: { email: CREDITS.devUserEmail } } },
            imageUrl: { startsWith: "data:image/" },
          },
          orderBy: { createdAt: "desc" },
          select: sourceSelect,
        });

  if (!sourceAsset) {
    throw new AnimationError(
      404,
      typeof input.sourceAssetId === "string"
        ? "Source asset not found."
        : "No real generated sprite found. Generate a character first.",
    );
  }
  const sourceCharacter = sourceAsset.character;
  if (!sourceCharacter || !sourceAsset.characterId) {
    throw new AnimationError(400, "Source asset has no character.");
  }
  if (!sourceAsset.imageUrl.startsWith("data:image/")) {
    throw new AnimationError(
      400,
      "Source asset must be a real generated sprite.",
    );
  }

  // Slice 0: always mock, regardless of PIXELLAB_API_KEY.
  const provider: AnimationProvider = "mock";
  const model = MOCK_ANIMATION_MODEL;
  const frames = createMockAnimationFrames(ANIMATION_FRAME_COUNT);
  const framesJson = JSON.stringify(frames);
  const direction = ANIMATION_DIRECTION;

  // Guarded decrement + rows only after all validation has passed. Any
  // failure below rolls the whole transaction back (no rows, no charge).
  return prisma.$transaction(async (tx) => {
    const charged = await tx.user.updateMany({
      where: {
        id: user.id,
        credits: { gte: CREDITS.animationCost },
      },
      data: { credits: { decrement: CREDITS.animationCost } },
    });
    if (charged.count === 0) {
      throw new AnimationError(402, "Not enough credits.");
    }

    const updatedUser = await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { credits: true },
    });

    const generation = await tx.generation.create({
      data: {
        prompt: action,
        model,
        cost: CREDITS.animationCost,
        status: "done",
      },
    });

    const animation = await tx.animation.create({
      data: {
        characterId: sourceCharacter.id,
        sourceAssetId: sourceAsset.id,
        action,
        frameCount: ANIMATION_FRAME_COUNT,
        fps,
        direction,
        framesJson,
        provider,
        model,
        generationId: generation.id,
      },
    });

    return {
      animationId: animation.id,
      generationId: generation.id,
      sourceAssetId: sourceAsset.id,
      characterId: sourceCharacter.id,
      action,
      frameCount: ANIMATION_FRAME_COUNT,
      fps,
      direction,
      size: sourceCharacter.size,
      palette: sourceCharacter.palette,
      provider,
      model,
      frames,
      creditsLeft: updatedUser.credits,
    };
  });
}

/** Exposed for tests/UI docs; Slice 1 uses these when calling v3. */
export { ANIMATION_ACTION_PROMPTS };
