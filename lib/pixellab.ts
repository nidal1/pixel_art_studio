import {
  PIXELLAB_PIXFLUX_URL,
  PIXELLAB_TIMEOUT_MS,
  getPixelLabConfig,
  resolvePixelLabCanvasSize,
} from "@/lib/pixellab-config";

/**
 * PixelLab PixFlux image generation - SERVER ONLY.
 *
 * Import this from route handlers / server code only (`lib/generation.ts` does).
 * `PIXELLAB_API_KEY` has no `NEXT_PUBLIC_` prefix, so it is never inlined into a
 * client bundle, and this module must never be imported from a `"use client"`
 * component. The key is never logged; errors are reduced to a kind + HTTP status.
 *
 * API contract verified against https://api.pixellab.ai/v2/openapi.json:
 *   POST https://api.pixellab.ai/v2/create-image-pixflux
 *   headers: Authorization: Bearer <PIXELLAB_API_KEY>, content-type: application/json
 *   body:    { description, image_size: { width, height }, no_background: true }
 *   success: { image: { type: "base64", base64, format: "png" }, usage?: { type, usd?, generations? } }
 *   errors:  401 invalid token, 402 insufficient credits, 422 validation,
 *            429 too many requests, 529 rate limit exceeded, 5xx server error
 *
 * PixFlux answers synchronously with the image, so there is no job to poll.
 */

export type PixelLabUsage = {
  type: "usd" | "generations";
  usd?: number;
  generations?: number;
};

export type PixelArtResult = {
  /** Raw base64 (no `data:` prefix), so callers control how it is stored. */
  imageBase64: string;
  mimeType: string;
  /** Canvas actually requested from the API (>= 32; a 16 request becomes 32). */
  canvasSize: number;
  usage?: PixelLabUsage;
};

export type PixelLabErrorKind =
  | "ConfigError"
  | "AuthError"
  | "InsufficientCreditsError"
  | "ValidationError"
  | "RateLimitError"
  | "ProviderError"
  | "TimeoutError"
  | "NetworkError";

/** Typed failure so callers can map status without parsing messages. */
export class PixelLabError extends Error {
  readonly kind: PixelLabErrorKind;
  readonly status?: number;

  constructor(kind: PixelLabErrorKind, message: string, status?: number) {
    super(message);
    this.name = kind;
    this.kind = kind;
    this.status = status;
  }
}

export type PixelArtInput = {
  prompt: string;
  size: number;
  palette: string;
};

/** Hint appended to the user's prompt; keeps every sprite in the house style. */
export function buildPixFluxDescription({
  prompt,
  size,
  palette,
}: PixelArtInput) {
  const subject = prompt
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[,\s]+$/, "");
  return [
    subject,
    "pixel art sprite",
    "full body",
    "centered",
    "side view",
    "transparent background",
    `${size}x${size}`,
    `palette ${palette}`,
    "crisp pixels",
    "no text",
    "no watermark",
  ].join(", ");
}

/** The API sometimes returns a full data URL inside `base64`; strip it. */
function stripDataUrlPrefix(value: string): string {
  return value.replace(/^data:[^;]+;base64,/, "");
}

function readMimeType(format: unknown): string {
  if (typeof format === "string" && /^[a-z0-9.+-]+$/i.test(format)) {
    return format.toLowerCase() === "jpg"
      ? "image/jpeg"
      : `image/${format.toLowerCase()}`;
  }
  return "image/png";
}

function readUsage(payload: unknown): PixelLabUsage | undefined {
  if (typeof payload !== "object" || payload === null) return undefined;
  const usage = (payload as { usage?: unknown }).usage;
  if (typeof usage !== "object" || usage === null) return undefined;

  const { type, usd, generations } = usage as Record<string, unknown>;
  if (type !== "usd" && type !== "generations") return undefined;

  return {
    type,
    ...(typeof usd === "number" ? { usd } : {}),
    ...(typeof generations === "number" ? { generations } : {}),
  };
}

/** Extract `image.base64`, tolerating a data-URL prefix and a missing `format`. */
function readImage(
  payload: unknown,
): Pick<PixelArtResult, "imageBase64" | "mimeType"> {
  if (typeof payload !== "object" || payload === null) {
    throw new PixelLabError(
      "ProviderError",
      "PixelLab returned an unexpected body.",
    );
  }

  const image = (payload as { image?: unknown }).image;
  if (typeof image !== "object" || image === null) {
    throw new PixelLabError("ProviderError", "PixelLab response had no image.");
  }

  const { base64, format } = image as Record<string, unknown>;
  if (typeof base64 !== "string" || base64.trim().length === 0) {
    throw new PixelLabError(
      "ProviderError",
      "PixelLab response had no image data.",
    );
  }

  return {
    imageBase64: stripDataUrlPrefix(base64.trim()),
    mimeType: readMimeType(format),
  };
}

function errorForStatus(status: number): PixelLabError {
  if (status === 401 || status === 403) {
    return new PixelLabError(
      "AuthError",
      "PixelLab rejected the API key.",
      status,
    );
  }
  if (status === 402) {
    return new PixelLabError(
      "InsufficientCreditsError",
      "PixelLab account has insufficient credits.",
      status,
    );
  }
  if (status === 400 || status === 422) {
    return new PixelLabError(
      "ValidationError",
      "PixelLab rejected the generation request.",
      status,
    );
  }
  if (status === 429 || status === 529) {
    return new PixelLabError(
      "RateLimitError",
      "PixelLab is rate limiting requests.",
      status,
    );
  }
  return new PixelLabError(
    "ProviderError",
    "PixelLab failed to generate the image.",
    status,
  );
}

/**
 * Generate one transparent-background pixel-art sprite with PixFlux.
 *
 * Throws `PixelLabError` (kind + status only, never the prompt or the key) so
 * `lib/generation.ts` can skip charging credits and return a 502.
 */
export async function generatePixelArt(
  input: PixelArtInput,
): Promise<PixelArtResult> {
  const { apiKey, configured } = getPixelLabConfig();
  if (!configured || !apiKey) {
    throw new PixelLabError(
      "ConfigError",
      "PIXELLAB_API_KEY is not set, so PixelLab cannot be used.",
    );
  }

  const canvasSize = resolvePixelLabCanvasSize(input.size);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PIXELLAB_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await fetch(PIXELLAB_PIXFLUX_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          description: buildPixFluxDescription(input),
          image_size: { width: canvasSize, height: canvasSize },
          no_background: true,
        }),
        signal: controller.signal,
        cache: "no-store",
      });
    } catch {
      if (controller.signal.aborted) {
        throw new PixelLabError(
          "TimeoutError",
          `PixelLab did not answer within ${PIXELLAB_TIMEOUT_MS / 1000}s.`,
        );
      }
      throw new PixelLabError(
        "NetworkError",
        "Could not reach PixelLab.",
        undefined,
      );
    }

    if (!response.ok) {
      // Drain the body so the connection is reusable, but never surface it:
      // provider error bodies can echo the prompt.
      await response.text().catch(() => "");
      throw errorForStatus(response.status);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new PixelLabError(
        "ProviderError",
        "PixelLab returned a non-JSON response.",
        response.status,
      );
    }

    const image = readImage(payload);
    return { ...image, canvasSize, usage: readUsage(payload) };
  } finally {
    clearTimeout(timeout);
  }
}
