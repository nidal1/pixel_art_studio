import { CREDITS } from "@/lib/credits";
import { prisma } from "@/lib/prisma";

/**
 * Server-side reads for dashboard pages. Wire these to the real session once
 * auth lands; for now everything is scoped to the seeded dev user.
 */
export const DEV_USER_EMAIL = CREDITS.devUserEmail;

export type LatestExportableAsset = {
  assetId: string;
  provider: "pixellab" | "mock";
  size: number;
  palette: string;
  characterName: string;
};

/**
 * The newest character asset for the dev user, so the canvas page can show the
 * export buttons for a stored sprite on load. Real generated sprites win over
 * mock placeholders; the result panel only renders the sprite when it has a
 * `data:image/...` URL, so mock rows fall back to placeholder rendering.
 */
export async function getLatestExportableAsset(): Promise<LatestExportableAsset | null> {
  const asset = await prisma.asset.findFirst({
    where: {
      character: { project: { user: { email: DEV_USER_EMAIL } } },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      imageUrl: true,
      character: { select: { name: true, size: true, palette: true } },
    },
  });

  if (!asset || !asset.character) return null;

  const isRaster =
    typeof asset.imageUrl === "string" &&
    asset.imageUrl.startsWith("data:image/");

  return {
    assetId: asset.id,
    provider: isRaster ? "pixellab" : "mock",
    size: asset.character.size,
    palette: asset.character.palette,
    characterName: asset.character.name,
  };
}

export type SplitSourceAsset = {
  assetId: string;
  imageUrl: string;
  provider: "pixellab" | "mock";
  size: number;
  palette: string;
  characterName: string;
};

/**
 * Source sprite for the Split & Rigging page (read-only, free). Prefers the
 * newest real PixFlux sprite (`data:image/...`) so the split editor works on a
 * real raster asset; falls back to the newest asset (mock placeholder) when no
 * raster asset exists yet. Returns null when there is nothing to split.
 */
export async function getLatestSplitAsset(): Promise<SplitSourceAsset | null> {
  const select = {
    id: true,
    imageUrl: true,
    character: { select: { name: true, size: true, palette: true } },
  } as const;

  const raster = await prisma.asset.findFirst({
    where: {
      character: { project: { user: { email: DEV_USER_EMAIL } } },
      imageUrl: { startsWith: "data:image/" },
    },
    orderBy: { createdAt: "desc" },
    select,
  });

  const asset =
    raster ??
    (await prisma.asset.findFirst({
      where: { character: { project: { user: { email: DEV_USER_EMAIL } } } },
      orderBy: { createdAt: "desc" },
      select,
    }));

  if (!asset || !asset.character || !asset.imageUrl) return null;

  const isRaster = asset.imageUrl.startsWith("data:image/");

  return {
    assetId: asset.id,
    imageUrl: asset.imageUrl,
    provider: isRaster ? "pixellab" : "mock",
    size: asset.character.size,
    palette: asset.character.palette,
    characterName: asset.character.name,
  };
}

/**
 * Source sprite for the Animate page (read-only). Unlike Split, animation
 * requires a real raster asset (`data:image/...`), so there is no mock
 * fallback: returns null when no real generated sprite is stored yet.
 */
export async function getLatestAnimatableAsset(): Promise<SplitSourceAsset | null> {
  const asset = await prisma.asset.findFirst({
    where: {
      character: { project: { user: { email: DEV_USER_EMAIL } } },
      imageUrl: { startsWith: "data:image/" },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      imageUrl: true,
      character: { select: { name: true, size: true, palette: true } },
    },
  });

  if (!asset || !asset.character || !asset.imageUrl) return null;

  return {
    assetId: asset.id,
    imageUrl: asset.imageUrl,
    provider: "pixellab",
    size: asset.character.size,
    palette: asset.character.palette,
    characterName: asset.character.name,
  };
}

export async function getDevUserSummary() {
  const user = await prisma.user.findUnique({
    where: { email: DEV_USER_EMAIL },
    select: {
      id: true,
      email: true,
      credits: true,
      projects: {
        select: {
          id: true,
          name: true,
          _count: { select: { characters: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!user) return null;

  const [characters, assets] = await Promise.all([
    prisma.character.count({ where: { project: { userId: user.id } } }),
    prisma.asset.count({
      where: { character: { project: { userId: user.id } } },
    }),
  ]);

  return {
    id: user.id,
    email: user.email,
    credits: user.credits,
    projectCount: user.projects.length,
    characterCount: characters,
    assetCount: assets,
    latestProject: user.projects[0] ?? null,
  };
}
