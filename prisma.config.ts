import path from "node:path";
import { defineConfig } from "prisma/config";

/**
 * Prisma 6.19+ reads this file for CLI behaviour.
 *
 * The SQLite URL is passed to the CLI as an ABSOLUTE path on purpose: Prisma's
 * SQLite connector resolves a relative file: URL from the CLI's own working
 * directory, which made `npm run db:migrate` (project root -> prisma/dev.db)
 * and `cd prisma && npx prisma ...` disagree about which file they meant. One
 * absolute path means the CLI and the app (`.env`
 * `DATABASE_URL=file:./prisma/dev.db`, same project root) always hit
 * `prisma/dev.db` - never a nested `prisma/prisma/dev.db`.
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
    // Resolved from the project root (this file's directory), not from prisma/.
    url:
      process.env.DATABASE_URL ||
      (process.env.NODE_ENV === "production"
        ? ""
        : `file:${path.join(process.cwd(), "prisma", "dev.db")}`),
  },
});
