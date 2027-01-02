import type { NextRequest } from "next/server";

import { CREDITS } from "@/lib/credits";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/export/animation/[animationId]?format=json|spritesheet|gif
 *
 * Free, force-dynamic, dev-user scoped. Slice 0 stores mock animation frames
 * (placeholder descriptors), so only JSON is exportable; spritesheet and GIF
 * return 400 "Export requires a real generated animation" until Slice 1 adds
 * real PNG frames. Never touches credits or calls PixelLab.
 */

export const dynamic = "force-dynamic";

const EXPORT_FORMATS = ["json", "spritesheet", "gif"] as const;
type ExportFormat = (typeof EXPORT_FORMATS)[number];

const MOCK_ANIMATION_EXPORT_ERROR =
  "Export requires a real generated animation";

function parseFormat(request: NextRequest): ExportFormat | null {
  const raw = request.nextUrl.searchParams.get("format")?.toLowerCase();
  if (!raw) return "json";
  return (EXPORT_FORMATS as readonly string[]).includes(raw)
    ? (raw as ExportFormat)
    : null;
}

function fileNameFor(characterName: string, size: number, action: string) {
  const slug =
    characterName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "character";
  return `${slug}-${size}x${size}-${action}`;
}

function contentDisposition(fileName: string) {
  return `attachment; filename="${fileName}"`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ animationId: string }> },
) {
  const { animationId } = await context.params;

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

  const animation = await prisma.animation.findFirst({
    where: {
      id: animationId,
      character: { project: { user: { email: CREDITS.devUserEmail } } },
    },
    select: {
      id: true,
      action: true,
      frameCount: true,
      fps: true,
      direction: true,
      provider: true,
      model: true,
      createdAt: true,
      character: { select: { name: true, size: true, palette: true } },
    },
  });

  if (!animation || !animation.character) {
    return Response.json({ error: "Animation not found." }, { status: 404 });
  }

  const isMock = animation.provider === "mock" || animation.model === "mock";

  if (format !== "json") {
    if (isMock) {
      return Response.json(
        { error: MOCK_ANIMATION_EXPORT_ERROR },
        { status: 400 },
      );
    }
    // Slice 1+: build a sprite sheet / GIF from real frames.
    return Response.json(
      { error: "Animation export is not implemented yet." },
      { status: 501 },
    );
  }

  const { character } = animation;
  const { size } = character;
  const delayMs = Math.max(1, Math.round(1000 / animation.fps));
  const frameRects = Array.from(
    { length: animation.frameCount },
    (_, index) => ({
      index,
      x: index * size,
      y: 0,
      w: size,
      h: size,
      delayMs,
    }),
  );

  const baseName = fileNameFor(character.name, size, animation.action);
  const body = {
    character: character.name,
    size,
    palette: character.palette,
    animation: animation.action,
    frames: animation.frameCount,
    fps: animation.fps,
    direction: animation.direction,
    provider: animation.provider,
    model: animation.model,
    frameWidth: size,
    frameHeight: size,
    sheetWidth: size * animation.frameCount,
    sheetHeight: size,
    frameRects,
    createdAt: animation.createdAt.toISOString(),
  };

  return Response.json(body, {
    status: 200,
    headers: {
      "Content-Disposition": contentDisposition(`${baseName}.json`),
      "Cache-Control": "no-store",
    },
  });
}
