/**
 * Animation options shared by the client editor and the server service.
 * Pure constants + guards only: safe to import from client components.
 */

export const ANIMATION_ACTIONS = ["idle", "walk", "run", "attack"] as const;
export type AnimationAction = (typeof ANIMATION_ACTIONS)[number];

export const ANIMATION_ACTION_LABELS: Record<AnimationAction, string> = {
  idle: "Idle",
  walk: "Walk",
  run: "Run",
  attack: "Attack",
};

/**
 * Motion prompt defaults for the future PixelLab `animate-with-text-v3` call
 * (Slice 1). Kept here so the UI can preview the intent and the server can
 * reuse the same wording.
 */
export const ANIMATION_ACTION_PROMPTS: Record<AnimationAction, string> = {
  idle: "idle, in place, side view, facing right",
  walk: "walk cycle, in place, side view, facing right",
  run: "run cycle, in place, side view, facing right",
  attack: "attack, casting lightning forward, side view, facing right",
};

/** Slice 0 fixed frame count. */
export const ANIMATION_FRAME_COUNT = 4;

export const ANIMATION_FPS_OPTIONS = [4, 6, 8, 12] as const;
export type AnimationFps = (typeof ANIMATION_FPS_OPTIONS)[number];
export const DEFAULT_ANIMATION_FPS: AnimationFps = 8;

/** Slice 0: direction is inferred from the source sprite. */
export const ANIMATION_DIRECTION = "side";
export const ANIMATION_DIRECTION_LABEL = "From source sprite";

/** Existing mock sprite path; mock frames never rasterise it. */
export const MOCK_ANIMATION_PLACEHOLDER = "/placeholder-sprite.svg";

/** Slice 0 mock frame descriptor stored in Animation.framesJson. */
export type MockAnimationFrame = {
  type: "mock";
  index: number;
};

/** Slice 1 will add real PNG frame descriptors to this union. */
export type AnimationFrame = MockAnimationFrame;

export function isAnimationAction(value: unknown): value is AnimationAction {
  return (
    typeof value === "string" &&
    (ANIMATION_ACTIONS as readonly string[]).includes(value)
  );
}

export function isAnimationFps(value: unknown): value is AnimationFps {
  return (
    typeof value === "number" &&
    (ANIMATION_FPS_OPTIONS as readonly number[]).includes(value)
  );
}

export function getAnimationPrompt(action: AnimationAction): string {
  return ANIMATION_ACTION_PROMPTS[action];
}

/** Four placeholder descriptors, one per frame; no pixels are generated. */
export function createMockAnimationFrames(
  frameCount: number = ANIMATION_FRAME_COUNT,
): MockAnimationFrame[] {
  return Array.from({ length: frameCount }, (_, index) => ({
    type: "mock" as const,
    index,
  }));
}
