/**
 * PixelLab (PixFlux) configuration - SERVER ONLY.
 *
 * The key is read from `PIXELLAB_API_KEY`, which has no `NEXT_PUBLIC_` prefix,
 * so Next never inlines it into a client bundle. Nothing here logs the key.
 *
 * Having no key is a supported state: `lib/generation.ts` then keeps using the
 * mock sprite, exactly like the Claude key keeps "Enhance with AI" disabled.
 *
 * Verified against the live OpenAPI spec (https://api.pixellab.ai/v2/openapi.json):
 *   POST /v2/create-image-pixflux
 *   Authorization: Bearer <PIXELLAB_API_KEY>
 *   body: { description, image_size: { width, height }, no_background }
 *   minimum canvas: 16 per axis in the schema, but the endpoint documents a
 *   32x32 minimum AREA - so 16 is generated at 32 and downscaled later.
 */

/** API root; override only for proxies or tests. */
export const PIXELLAB_API_BASE = "https://api.pixellab.ai/v2";

/** PixFlux text-to-image endpoint (not asynchronous: the image is the response). */
export const PIXELLAB_PIXFLUX_URL = `${PIXELLAB_API_BASE}/create-image-pixflux`;

/** Read-only account balance endpoint (USD credits + subscription generations). */
export const PIXELLAB_BALANCE_URL = `${PIXELLAB_API_BASE}/balance`;

/** Request budget for one image (milliseconds). PixFlux can take seconds. */
export const PIXELLAB_TIMEOUT_MS = 60_000;

/** Smallest canvas PixFlux reliably produces (the docs state a 32x32 minimum area). */
export const PIXELLAB_MIN_CANVAS = 32;

/** Largest canvas PixFlux accepts, per the OpenAPI `ImageSize` schema. */
export const PIXELLAB_MAX_CANVAS = 400;

/** Stored in `Generation.model` so rows can be told apart from mock runs. */
export const PIXELLAB_MODEL = "pixellab-pixflux";

export type PixelLabConfig = {
  configured: boolean;
  apiKey?: string;
};

/**
 * Reads the key on every call instead of caching it: `next dev` reloads `.env`
 * on change, and caching would keep a stale "configured" answer after a key is
 * added or removed. Reading one env var is free.
 */
export function getPixelLabConfig(): PixelLabConfig {
  const apiKey = process.env.PIXELLAB_API_KEY?.trim();
  return { configured: Boolean(apiKey), apiKey: apiKey || undefined };
}

/** True when PIXELLAB_API_KEY is set, so real image generation can run. */
export function isPixelLabConfigured(): boolean {
  return getPixelLabConfig().configured;
}

/**
 * PixFlux needs at least 32x32. A requested 16 becomes a 32x32 generation, and
 * `lib/post-process.ts` then nearest-neighbour downscales it to the true 16x16
 * before it is stored.
 */
export function resolvePixelLabCanvasSize(size: number): number {
  const clamped = Math.min(
    Math.max(size, PIXELLAB_MIN_CANVAS),
    PIXELLAB_MAX_CANVAS,
  );
  return clamped;
}
