import sharp from "sharp";

/**
 * Post-processing pipeline for generated sprites - SERVER ONLY.
 *
 * PixelLab's PixFlux returns a PNG at the requested canvas size (>= 32x32). The
 * pipeline turns that into the sprite the game actually needs:
 *   1. resize to the exact target size with nearest-neighbour sampling (this is
 *      what turns a 32x32 PixFlux canvas into a real 16x16 sprite),
 *   2. optionally snap every opaque pixel to the nearest palette colour,
 *   3. encode PNG with the alpha channel intact - never flattened onto a
 *      background.
 *
 * Each step is a pure function over a raw RGBA buffer so steps can be tested,
 * reordered or reused by the export route on their own. `sharp` was already
 * installed as Next's optional dependency; it is now declared in package.json.
 *
 * The mock sprite is an SVG (`/placeholder-sprite.svg`), not a bitmap, so it is
 * NOT run through this pipeline: rasterising a placeholder into something that
 * looks like a generated asset would be misleading, and the mock is only a
 * stand-in until a real provider is configured (see lib/generation.ts).
 */

export type RgbaImage = {
  /** Raw RGBA bytes, 4 per pixel, row-major, straight (non-premultiplied) alpha. */
  data: Buffer;
  width: number;
  height: number;
};

export type PostProcessInput =
  | Buffer
  | {
      /** Raw base64 (no `data:` prefix) or a full `data:image/png;base64,...` URL. */
      base64: string;
      mimeType?: string;
    };

/** Raised for any image the pipeline cannot handle (bad base64, non-image, ...). */
export class PostProcessError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PostProcessError";
  }
}

type Rgb = readonly [number, number, number];

/**
 * PICO-8 palette (16 colours) - the official hex values from the PICO-8 manual.
 * Order does not matter for nearest-colour matching.
 */
export const PICO8_PALETTE: readonly Rgb[] = [
  [0x00, 0x00, 0x00], // 0 black
  [0x1d, 0x2b, 0x53], // 1 dark blue
  [0x7e, 0x25, 0x53], // 2 dark purple
  [0x00, 0x87, 0x51], // 3 dark green
  [0xab, 0x52, 0x36], // 4 brown
  [0x5f, 0x57, 0x4f], // 5 dark grey
  [0xc2, 0xc3, 0xc7], // 6 light grey
  [0xff, 0xf1, 0xe8], // 7 white
  [0xff, 0x00, 0x4d], // 8 red
  [0xff, 0xa3, 0x00], // 9 orange
  [0xff, 0xec, 0x27], // 10 yellow
  [0x00, 0xe4, 0x36], // 11 green
  [0x29, 0xad, 0xff], // 12 blue
  [0x83, 0x76, 0x9c], // 13 indigo
  [0xff, 0x77, 0xa8], // 14 pink
  [0xff, 0xcc, 0xaa], // 15 peach
];

/**
 * SWEETIE-16 palette (16 colours) - the well-known Sweetie 16 palette by
 * GrafxKid (lospec). Also 16 colours, so it shares the same quantiser.
 */
export const SWEETIE_16_PALETTE: readonly Rgb[] = [
  [0x1a, 0x1c, 0x2c], // 0
  [0x5d, 0x27, 0x5d], // 1
  [0xb1, 0x3e, 0x53], // 2
  [0xef, 0x7d, 0x57], // 3
  [0xff, 0xcd, 0x75], // 4
  [0xa7, 0xf0, 0x70], // 5
  [0x38, 0xb7, 0x64], // 6
  [0x25, 0x71, 0x79], // 7
  [0x29, 0x36, 0x6f], // 8
  [0x3b, 0x5d, 0xc9], // 9
  [0x41, 0xa6, 0xf6], // 10
  [0x73, 0xef, 0xf7], // 11
  [0xf4, 0xf4, 0xf4], // 12
  [0x94, 0xb0, 0xc2], // 13
  [0x56, 0x6c, 0x86], // 14
  [0x33, 0x3c, 0x57], // 15
];

export type PaletteName = "PICO-8" | "SWEETIE-16";

export const SPRITE_PALETTES: Record<PaletteName, readonly Rgb[]> = {
  "PICO-8": PICO8_PALETTE,
  "SWEETIE-16": SWEETIE_16_PALETTE,
};

/**
 * Resolve a `Character.palette` value to palette colours. `"Custom"` has no
 * fixed swatches (it would come from a user-editable palette later), so it
 * returns `null` and quantisation is skipped.
 */
export function getPaletteColors(palette: string): readonly Rgb[] | null {
  if (palette in SPRITE_PALETTES) {
    return SPRITE_PALETTES[palette as PaletteName];
  }
  return null;
}

/** Decode a PNG buffer (or base64 / data URL) into raw RGBA regardless of source colour type. */
export async function decodeImageToRgba(
  input: PostProcessInput,
): Promise<RgbaImage> {
  let buffer: Buffer;
  if (Buffer.isBuffer(input)) {
    buffer = input;
  } else if (typeof input?.base64 === "string") {
    const raw = input.base64.includes(",")
      ? input.base64.slice(input.base64.indexOf(",") + 1)
      : input.base64;
    buffer = Buffer.from(raw, "base64");
  } else {
    throw new PostProcessError("Expected a PNG buffer or base64 image string.");
  }

  if (buffer.length === 0) {
    throw new PostProcessError("Image data is empty.");
  }

  try {
    const { data, info } = await sharp(buffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    return { data, width: info.width, height: info.height };
  } catch (cause) {
    throw new PostProcessError("Could not decode image data.", { cause });
  }
}

/**
 * Step 1 - resize to an exact width x height using nearest-neighbour sampling.
 *
 * Nearest-neighbour is the only right kernel for pixel art: it copies whole
 * pixels rather than blending them, so edges stay crisp and colours stay exact.
 * Done on the raw RGBA grid here rather than through sharp's pipeline: sharp
 * premultiplies alpha in `raw()` output, which rounds the colours of partially
 * transparent pixels, and nearest sampling is a pure index remap anyway.
 */
export function resizeNearest(
  image: RgbaImage,
  width: number,
  height: number,
): RgbaImage {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1
  ) {
    throw new PostProcessError("Target size must be positive integers.");
  }

  if (image.width === width && image.height === height) {
    return { data: Buffer.from(image.data), width, height };
  }

  const output = Buffer.allocUnsafe(width * height * 4);

  // Map each destination column / row back to its source pixel (nearest
  // sample: floor(srcPos)). `x` is precomputed once per column.
  const sourceX = new Array<number>(width);
  for (let x = 0; x < width; x += 1) {
    sourceX[x] = Math.min(
      image.width - 1,
      Math.floor((x * image.width) / width),
    );
  }

  for (let y = 0; y < height; y += 1) {
    const sy = Math.min(
      image.height - 1,
      Math.floor((y * image.height) / height),
    );
    const sourceRow = sy * image.width * 4;
    const destRow = y * width * 4;

    for (let x = 0; x < width; x += 1) {
      const sourceOffset = sourceRow + sourceX[x] * 4;
      const destOffset = destRow + x * 4;
      output[destOffset] = image.data[sourceOffset];
      output[destOffset + 1] = image.data[sourceOffset + 1];
      output[destOffset + 2] = image.data[sourceOffset + 2];
      output[destOffset + 3] = image.data[sourceOffset + 3];
    }
  }

  return { data: output, width, height };
}

/** Squared Euclidean distance in RGB space; avoids a sqrt per swatch. */
function nearestPaletteColor(
  r: number,
  g: number,
  b: number,
  palette: readonly Rgb[],
): Rgb {
  let best = palette[0];
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const swatch of palette) {
    const dr = r - swatch[0];
    const dg = g - swatch[1];
    const db = b - swatch[2];
    const distance = dr * dr + dg * dg + db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = swatch;
    }
  }

  return best;
}

/**
 * Step 2 - snap every opaque pixel to the nearest palette colour. Transparent
 * pixels are left completely untouched (their RGB is whatever the source had,
 * which is irrelevant because alpha is 0).
 */
export function quantizeToPalette(
  image: RgbaImage,
  palette: readonly Rgb[],
): RgbaImage {
  if (palette.length === 0) return { ...image, data: Buffer.from(image.data) };

  const output = Buffer.from(image.data);

  for (let offset = 0; offset < output.length; offset += 4) {
    if (output[offset + 3] === 0) continue;

    const [r, g, b] = nearestPaletteColor(
      output[offset],
      output[offset + 1],
      output[offset + 2],
      palette,
    );
    output[offset] = r;
    output[offset + 1] = g;
    output[offset + 2] = b;
  }

  return { data: output, width: image.width, height: image.height };
}

/** Encode raw RGBA back to a PNG buffer, preserving the alpha channel. */
export async function encodePng(image: RgbaImage): Promise<Buffer> {
  return sharp(image.data, {
    raw: { width: image.width, height: image.height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export type PostProcessOptions = {
  /** Destination size in pixels (square). */
  size: number;
  /** Palette name; unknown values or `"Custom"` leave colours untouched. */
  palette: string;
  /**
   * When true, only resize + keep transparency and skip palette quantisation.
   */
  skipQuantize?: boolean;
};

export type PostProcessResult = {
  png: Buffer;
  /** The final RGBA pixels (same data the PNG was encoded from). */
  image: RgbaImage;
  width: number;
  height: number;
  palette: string;
};

/**
 * Full pipeline for one stored/generated sprite: decode -> nearest resize ->
 * optional palette quantise -> PNG. Used by generation (before the credit
 * transaction) and by the export route.
 */
export async function postProcessPng(
  input: PostProcessInput,
  options: PostProcessOptions,
): Promise<PostProcessResult> {
  const decoded = await decodeImageToRgba(input);
  const resized = await resizeNearest(decoded, options.size, options.size);
  const colors = options.skipQuantize
    ? null
    : getPaletteColors(options.palette);
  const processed = colors ? quantizeToPalette(resized, colors) : resized;
  const png = await encodePng(processed);

  return {
    png,
    image: processed,
    width: processed.width,
    height: processed.height,
    palette: options.palette,
  };
}

export type SpriteSheetResult = {
  png: Buffer;
  /** Individual frame size (square). */
  frameSize: number;
  /** Number of frames laid out left-to-right. */
  frameCount: number;
  /** Full sheet width = frameSize * frameCount. */
  width: number;
  height: number;
  frames: Array<{ x: number; y: number; w: number; h: number }>;
};

/**
 * Build a horizontal sprite sheet from post-processed frames: frames are laid
 * out in one row with no padding and no overlap, width = frameSize * count.
 *
 * Accepts either one RgbaImage (the original single-frame caller; with
 * `frameCount` it repeats that frame, so existing behaviour is unchanged) or
 * an array of same-sized square frames for animation export.
 */
export async function buildSpriteSheet(
  frameOrFrames: RgbaImage | RgbaImage[],
  options: { frameCount?: number } = {},
): Promise<SpriteSheetResult> {
  const inputFrames = Array.isArray(frameOrFrames)
    ? frameOrFrames
    : [frameOrFrames];

  if (inputFrames.length === 0) {
    throw new PostProcessError("Sprite sheet requires at least one frame.");
  }

  const first = inputFrames[0];
  const frameSize = first.width;

  for (const frame of inputFrames) {
    if (frame.width !== frame.height) {
      throw new PostProcessError("Sprite sheet frames must be square.");
    }
    if (frame.width !== frameSize || frame.height !== first.height) {
      throw new PostProcessError("Sprite sheet frames must be the same size.");
    }
  }

  const frameCount = Math.max(
    1,
    Math.floor(options.frameCount ?? inputFrames.length),
  );
  const width = frameSize * frameCount;
  const frameBytes = first.data.length;
  const sheet = Buffer.alloc(frameBytes * frameCount);

  for (let index = 0; index < frameCount; index += 1) {
    const source =
      inputFrames.length === 1
        ? first
        : inputFrames[index % inputFrames.length];
    source.data.copy(sheet, index * frameBytes);
  }

  const png = await encodePng({ data: sheet, width, height: frameSize });
  const frames = Array.from({ length: frameCount }, (_, index) => ({
    x: index * frameSize,
    y: 0,
    w: frameSize,
    h: frameSize,
  }));

  return { png, frameSize, frameCount, width, height: frameSize, frames };
}
