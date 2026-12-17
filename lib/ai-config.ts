/**
 * Claude (Anthropic) configuration for prompt enhancement.
 *
 * Server-only: nothing here is prefixed with `NEXT_PUBLIC_`, so the key never
 * reaches a client bundle. Claude is used ONLY to rewrite prompts - image
 * generation is still the mock in `lib/generation.ts` (fal.ai / PixelLab come
 * later). Having no key is a supported state: the Enhance button simply tells
 * the user how to enable it.
 */

/** Recommended + cheap default when ANTHROPIC_MODEL is unset. */
export const DEFAULT_ANTHROPIC_MODEL = "claude-haiku-4-5";

/** Messages API base URL; override only for proxies or tests. */
export const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";

/** Current versioned header required by the Messages API. */
export const ANTHROPIC_API_VERSION = "2023-06-01";

/** Request budget for one enhancement (milliseconds). */
export const ANTHROPIC_TIMEOUT_MS = 30_000;

type ClaudeConfig = {
  configured: boolean;
  apiKey?: string;
  model: string;
};

let cached: ClaudeConfig | null = null;

/** Reads the key + model once per server process. Never logs the key. */
export function getClaudeConfig(): ClaudeConfig {
  if (cached) return cached;

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL;

  cached = { configured: Boolean(apiKey), apiKey, model };
  return cached;
}

/** True when ANTHROPIC_API_KEY is set, so prompt enhancement can run. */
export function isClaudeConfigured(): boolean {
  return getClaudeConfig().configured;
}

/** Model name to report back to the client (safe: not a secret). */
export function getClaudeModel(): string {
  return getClaudeConfig().model;
}
