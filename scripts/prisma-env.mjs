/**
 * Entry point for the `db:*` scripts: makes `npm run db:*` work from a plain
 * shell (PowerShell or bash) without exporting anything first.
 *
 * Why it exists:
 * - Prisma 6.19 stops reading `.env` as soon as `prisma.config.ts` exists, even
 *   though `prisma.config.ts` does not read `.env` either ("skipping environment
 *   variable loading"). So the CLI sees no DATABASE_URL and fails with
 *   "Environment variable not found: DATABASE_URL".
 * - Prisma 6.19 also ignores `datasource.url` inside `prisma.config.ts`, and its
 *   schema engine resolves a *relative* `file:` URL against the schema directory
 *   (`prisma/`). `.env` holds `file:./prisma/dev.db` for the app (Next.js reads
 *   it from the project root), which the CLI turned into `prisma/prisma/dev.db`.
 *
 * So: read `.env` once (Node's own parser, no dependency), resolve a relative
 * SQLite path against the project root, and hand the result to the Prisma CLI.
 *
 * Usage: node scripts/prisma-env.mjs <prisma args...>
 */
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = join(projectRoot, ".env");

if (!existsSync(envFile)) {
  console.error(
    `Missing ${envFile}. Copy .env.example to .env (it sets DATABASE_URL=file:./prisma/dev.db).`,
  );
  process.exit(1);
}

// Node's parser: supports quotes/comments, and real shell values win over .env.
process.loadEnvFile(envFile);

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) {
  console.error(
    "DATABASE_URL is missing from .env. Set it to file:./prisma/dev.db.",
  );
  process.exit(1);
}

/**
 * Turns `file:./prisma/dev.db` into `file:<projectRoot>/prisma/dev.db`.
 * Absolute paths and non-SQLite URLs (Postgres, for example) pass through.
 */
function toAbsoluteFileUrl(url) {
  if (!url.startsWith("file:")) return url;

  const target = url.slice("file:".length).replace(/\\/g, "/");
  if (isAbsolute(target) || /^[a-zA-Z]:\//.test(target)) return url;

  return `file:${resolve(projectRoot, target).replace(/\\/g, "/")}`;
}

process.env.DATABASE_URL = toAbsoluteFileUrl(rawUrl);

const require = createRequire(import.meta.url);
const prismaCli = require.resolve("prisma/build/index.js");

const child = spawn(process.execPath, [prismaCli, ...process.argv.slice(2)], {
  cwd: projectRoot,
  env: process.env,
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});

child.on("error", (error) => {
  console.error(`Could not run the Prisma CLI: ${error.message}`);
  process.exit(1);
});
