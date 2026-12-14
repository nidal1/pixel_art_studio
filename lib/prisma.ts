import { PrismaClient } from "@prisma/client";

/**
 * Singleton Prisma client for the Next.js App Router.
 *
 * Route handlers and server components are bundled separately (and re-evaluated
 * on every hot reload), so an uncached `new PrismaClient()` leaks connections
 * and exhausts SQLite handles. Stash the instance on `globalThis` — that is the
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
