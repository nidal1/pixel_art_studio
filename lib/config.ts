/**
 * Single place for app-wide constants and branding.
 */
export const siteConfig = {
  name: "Pixel Art Studio",
  shortName: "PAS",
  tagline: "A tiny maker's workspace for pixel art.",
  version: "0.1.0",
  status: "pre-alpha",
} as const;

/**
 * Public (unauthenticated) navigation, used on the landing page and the auth
 * screens.
 */
export const publicNavigation = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/login", label: "Sign in" },
] as const;
