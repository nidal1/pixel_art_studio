import { CREDITS } from "@/lib/credits";
import { prisma } from "@/lib/prisma";

/**
 * Server-side reads for dashboard pages. Wire these to the real session once
 * auth lands; for now everything is scoped to the seeded dev user.
 */
export const DEV_USER_EMAIL = CREDITS.devUserEmail;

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
