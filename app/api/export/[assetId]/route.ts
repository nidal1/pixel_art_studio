import type { NextRequest } from "next/server";

import { CREDITS } from "@/lib/credits";
import { buildSpriteSheet, postProcessPng } from "@/lib/post-process";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/export/[assetId]?format=png|spritesheet|json
 *
 * Exports a stored character asset:
 *   png         - the sprite at its exact Character size, transparent PNG
 *   spritesheet - horizontal sheet (1 frame today, frames in a row, no padding)
 *   json        - metadata + frame rects
 *
 * PNG / spritesheet re-run the post-processing pipeline (`lib/post-process.ts`)
 * on the stored sprite so the file always matches the Character's size and
 * palette, including rows stored before the pipeline existed (a 32x32 PixFlux
 * canvas that should be exported at 16, for example). Because the pipeline is
 * idempotent, rows already processed at storage time come out unchanged.
 *
 * Free: never touches credits, never calls PixelLab. `force-dynamic` so the
 * response is always computed from the current row.
 *
 * Auth: the same dev-user pattern as the other routes (no session yet) - the
 * asset has to belong to a project of the seeded dev user.
 */

export const dynamic = "force-dynamic";

const EXPORT_FORMATS = ["png", "spritesheet", "json"] as const;
type ExportFormat = (typeof EXPORT_FORMATS)[number];

const MOCK_EXPORT_ERROR = "Export PNG requires a real generated sprite";

/** A character asset with the columns the export needs. `character` is required here. */
async function findCharacterAssetForUser(assetId: string, userId: string) {
  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      character: { project: { userId } },
    },
    select: {
      id: true,
      imageUrl: true,
      createdAt: true,
      character: {
        select: {
          name: true,
          prompt: true,
          size: true,
          palette: true,
        },
      },
    },
  });

  // Assets without a character (future tilesets / VFX) have nothing to export yet.
  if (!asset || !asset.character) return null;

  return { ...asset, character: asset.character };
}

/**
 * The sprite is stored as a data URL. Anything else (the mock SVG path) is
 * not a generated bitmap and cannot be exported as PNG.
 */
function isRasterDataUrl(
  imageUrl: string | null | undefined,
): imageUrl is string {
  return typeof imageUrl === "string" && imageUrl.startsWith("data:image/");
}

function fileNameFor(characterName: string, size: number) {
  const slug =
    characterName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "character";
  return `${slug}-${size}x${size}`;
}

function parseFormat(request: NextRequest): ExportFormat | null {
  const raw = request.nextUrl.searchParams.get("format")?.toLowerCase();
  if (!raw) return "png";
  return (EXPORT_FORMATS as readonly string[]).includes(raw)
    ? (raw as ExportFormat)
    : null;
}

function contentDisposition(fileName: string) {
  return `attachment; filename="${fileName}"`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ assetId: string }> },
) {
  const { assetId } = await context.params;

  const rawFormat = request.nextUrl.searchParams.get("format");
  const format = parseFormat(request);
  if (!format) {
    return Response.json(
      {
        error: `Unsupported export format "${rawFormat}". Use ${EXPORT_FORMATS.join(", ")}.`,
      },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: CREDITS.devUserEmail },
    select: { id: true },
  });
  if (!user) {
    return Response.json(
      { error: "Database not seeded. Run `npx prisma db seed` first." },
      { status: 503 },
    );
  }

  // 404 for unknown ids AND for assets that belong to another user's project.
  const asset = await findCharacterAssetForUser(assetId, user.id);
  if (!asset) {
    return Response.json({ error: "Asset not found." }, { status: 404 });
  }

  const { character } = asset;
  const { size, palette } = character;
  const isRaster = isRasterDataUrl(asset.imageUrl);
  const baseName = fileNameFor(character.name, size);

  if (format === "json") {
    const body = {
      character: character.name,
      size,
      palette,
      prompt: character.prompt,
      provider: isRaster ? "pixellab" : "mock",
      model: isRaster ? "pixellab-pixflux" : "mock",
      frameWidth: size,
      frameHeight: size,
      frames: [{ x: 0, y: 0, w: size, h: size }],
      createdAt: asset.createdAt.toISOString(),
    };

    return Response.json(body, {
      status: 200,
      headers: {
        "Content-Disposition": contentDisposition(`${baseName}.json`),
        "Cache-Control": "no-store",
      },
    });
  }

  // PNG and sprite sheet need a real bitmap; the mock is an SVG placeholder.
  if (!isRaster) {
    return Response.json({ error: MOCK_EXPORT_ERROR }, { status: 400 });
  }

  try {
    const result = await postProcessPng(
      { base64: asset.imageUrl },
      { size, palette },
    );

    if (format === "png") {
      return new Response(new Uint8Array(result.png), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition": contentDisposition(`${baseName}.png`),
          "Cache-Control": "no-store",
        },
      });
    }

    // One post-process pass feeds both the PNG pixels and the sheet layout.
    const sheet = await buildSpriteSheet(result.image, { frameCount: 1 });

    return new Response(new Uint8Array(sheet.png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": contentDisposition(
          `${baseName}-spritesheet.png`,
        ),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(
      `Export failed: ${error instanceof Error ? error.name : "UnknownError"}`,
    );
    return Response.json(
      { error: "Could not export this asset." },
      { status: 500 },
    );
  }
}
