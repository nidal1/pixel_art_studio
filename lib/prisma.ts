import { PrismaClient } from "@prisma/client";

/**
 * SQLite resolves a relative `file:` URL against the schema location baked into
 * the generated client, not against the project root. `.env` (and the README)
 * use `file:./prisma/dev.db` for readability, so normalise it to an absolute
 * path here - otherwise the runtime looks for a nested `prisma/prisma/dev.db`
 * and fails with "Error code 14: Unable to open the database file".
 *
 * Deliberately dependency-free (no `node:path`): this module is also pulled into
 * client-side graphs through shared imports, where Node builtins cannot resolve.
 * Non-file URLs (Postgres for production) and absolute paths pass through.
 */
function resolveDatabaseUrl(url: string | undefined) {
  if (!url || !url.startsWith("file:")) return url;

  const target = url.slice("file:".length).replace(/\\/g, "/");
  if (target.startsWith("/") || /^[a-zA-Z]:\//.test(target)) return url;

  if (typeof process === "undefined" || !process.cwd) return url;
  const root = process.cwd().replace(/\\/g, "/").replace(/\/+$/, "");

  return `file:${root}/${target.replace(/^(\.\/)+/, "")}`;
}

const databaseUrl = resolveDatabaseUrl(process.env.DATABASE_URL);
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;

/**
 * Singleton Prisma client for the Next.js App Router.
 *
 * Route handlers and server components are bundled separately (and re-evaluated
 * on every hot reload), so an uncached `new PrismaClient()` leaks connections
 * and exhausts SQLite handles. Stash the instance on `globalThis` - that is the
 * one place Next.js dev tooling can't swap out from under us.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
