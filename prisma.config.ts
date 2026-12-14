import path from "node:path";
import { defineConfig } from "prisma/config";

/**
 * Prisma 6.19+ reads this file for CLI behaviour. Paths are resolved relative
 * to the project root (SQLite URLs are relative to `.env`, which Next.js also
 * loads) and deliberately live outside `prisma/` so migrations never try to
 * lint the generated client.
 *
 * Prisma's config loader does not read `.env` files, so instead of `env()` we
 * read `process.env.DATABASE_URL` with a fallback: any URL that is set (shell,
 * CI, hosting) wins, and a fresh clone gets the local SQLite file with zero
 * setup. Production stays strict.
 */
export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    path: path.join("prisma", "migrations"),
    // Node 22 strips the TypeScript types natively, so no tsx/ts-node needed.
    seed: "node prisma/seed.ts",
  },
  datasource: {
    url:
      process.env.DATABASE_URL ||
      (process.env.NODE_ENV === "production" ? "" : "file:./prisma/dev.db"),
  },
});
