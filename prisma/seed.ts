/**
 * Idempotent development seed: `npx prisma db seed` (wired up in
 * `prisma.config.ts`). Safe to run repeatedly — every write is an upsert.
 *
 * Deliberately body-only (no type hints beyond erasable syntax) so Node 22 can
 * strip the types and run it directly via `node prisma/seed.ts`, with no tsx or
 * ts-node binary needed.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Local copies of lib/credits.ts (single-source of truth for the app) and the
// seed literals from the brief.
const DEV_USER_EMAIL = "dev@pixellab.local";
const STARTING_CREDITS = 40;
const PROJECT_NAME = "Lightning Character";
const CHARACTER = {
  name: "Lightning Boy",
  prompt: "white hair boy with lightning power",
  size: 32,
  palette: "PICO-8",
};

async function main() {
  const user = await prisma.user.upsert({
    where: { email: DEV_USER_EMAIL },
    update: {},
    create: { email: DEV_USER_EMAIL, credits: STARTING_CREDITS },
  });

  // Projects have no unique constraint to upsert on, so look one up first.
  const existingProject = await prisma.project.findFirst({
    where: { userId: user.id, name: PROJECT_NAME },
  });

  const project =
    existingProject ??
    (await prisma.project.create({
      data: {
        name: PROJECT_NAME,
        styleReference: "PICO-8 shonen anime sprite, 16 colours",
        userId: user.id,
      },
    }));

  const existingCharacter = await prisma.character.findFirst({
    where: { projectId: project.id, name: CHARACTER.name },
  });

  const character =
    existingCharacter ??
    (await prisma.character.create({
      data: { ...CHARACTER, projectId: project.id },
    }));

  console.log("Seed complete:");
  console.log(
    `  user      ${user.email} (${user.id}) - ${user.credits} credits`,
  );
  console.log(`  project   ${project.name} (${project.id})`);
  console.log(`  character ${character.name} (${character.id})`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
