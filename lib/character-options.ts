/**
 * Character options shared by the client form and the API routes.
 *
 * Kept in its own module so `"use client"` components can import the option
 * lists without pulling in `lib/generation.ts` (Prisma + the PixelLab client,
 * both server-only).
 */

/** Character sizes the generator accepts (pixels). */
export const CHARACTER_SIZES = [16, 32, 64] as const;

/** Palettes the generator accepts. Stored as plain strings in SQLite. */
export const CHARACTER_PALETTES = ["PICO-8", "SWEETIE-16", "Custom"] as const;

export type CharacterSize = (typeof CHARACTER_SIZES)[number];
export type CharacterPalette = (typeof CHARACTER_PALETTES)[number];
