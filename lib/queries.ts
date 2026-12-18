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
