import {
  ANTHROPIC_API_URL,
  ANTHROPIC_API_VERSION,
  ANTHROPIC_TIMEOUT_MS,
  getClaudeConfig,
  isClaudeConfigured,
} from "@/lib/ai-config";

/**
 * Claude-powered prompt enhancement - SERVER ONLY.
 *
 * Import this from route handlers / server code only. `ANTHROPIC_API_KEY` has no
 * `NEXT_PUBLIC_` prefix, so it is never inlined into a client bundle, and this
 * module must never be imported from a `"use client"` component.
 *
 * Claude ONLY rewrites the text the user typed - it never generates an image.
 * Image generation stays the mock in `lib/generation.ts` until fal.ai or
 * PixelLab lands. See AGENTS.md: "Claude = prompt enhancement ONLY".
 *
 * Anthropic Messages API (as implemented below):
 *   POST https://api.anthropic.com/v1/messages
 *   headers: x-api-key: <ANTHROPIC_API_KEY>, anthropic-version: 2023-06-01,
 *            content-type: application/json
 *   body:    { model, max_tokens, temperature, system, messages: [{ role: "user", content }] }
 *   success: { content: [{ type: "text", text }], ... }
 *   error:   { type: "error", error: { type, message } }
 */

export const ENHANCE_SYSTEM_PROMPT = [
  "You are a pixel-art prompt expert for indie games.",
  "Rewrite the user's short idea into ONE detailed prompt for a pixel-art sprite generator.",
  "Rules: keep the user's idea, add: full body, centered, side view, transparent background, {size}x{size} pixels, palette {palette}, crisp pixels, no blur, no background, no text, no watermark.",
  "Return ONLY the enhanced prompt, no explanation, no quotes, max 80 words.",
].join(" ");

/** Upper bound for one enhanced prompt (the system prompt asks for max 80 words). */
export const MAX_ENHANCED_CHARS = 1_000;

export type PromptEnhancementInput = {
  prompt: string;
  size: number;
  palette: string;
};

export type PromptEnhancement = {
  enhanced: string;
  original: string;
};

export type EnhanceErrorKind =
  "ConfigError" | "AuthError" | "RateLimitError" | "ProviderError";

/** Typed failure so the route can map it to a status without guessing. */
export class EnhanceError extends Error {
  readonly kind: EnhanceErrorKind;

  constructor(kind: EnhanceErrorKind, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = kind;
    this.kind = kind;
  }
}

function buildUserMessage(input: PromptEnhancementInput) {
  return [
    `User idea: ${input.prompt}`,
    `Target size: ${input.size}x${input.size} pixels`,
    `Palette: ${input.palette}`,
  ].join("\n");
}

/** Shape guard for `content: [{ type: "text", text }]` blocks. */
function readTextContent(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;

  const { content } = payload as { content?: unknown };
  if (!Array.isArray(content)) return null;

  const text = content
    .filter(
      (block): block is { type: string; text: string } =>
        typeof block === "object" &&
        block !== null &&
        (block as { type?: unknown }).type === "text" &&
        typeof (block as { text?: unknown }).text === "string",
    )
    .map((block) => block.text.trim())
    .filter(Boolean)
    .join(" ");

  return text || null;
}

function stripWrapperQuotes(text: string) {
  return text
    .replace(/^["'""'']+/, "")
    .replace(/["'""'']+$/, "")
    .trim();
}

/**
 * Asks Claude to rewrite `prompt` into one detailed pixel-art prompt.
 * Never touches the database and never charges credits.
 */
export async function enhancePrompt(
  input: PromptEnhancementInput,
): Promise<PromptEnhancement> {
  const prompt = input.prompt.trim();

  if (!isClaudeConfigured()) {
    throw new EnhanceError(
      "ConfigError",
      "Prompt enhancement is not configured. Set ANTHROPIC_API_KEY in .env.",
    );
  }

  const { apiKey, model } = getClaudeConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ANTHROPIC_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey ?? "",
        "anthropic-version": ANTHROPIC_API_VERSION,
      },
      body: JSON.stringify({
        model,
        max_tokens: 200,
        temperature: 0.7,
        system: ENHANCE_SYSTEM_PROMPT,
        messages: [
          { role: "user", content: buildUserMessage({ ...input, prompt }) },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (cause) {
    throw new EnhanceError(
      "ProviderError",
      "Could not reach the prompt-enhancement service.",
      cause,
    );
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 401 || response.status === 403) {
    throw new EnhanceError(
      "AuthError",
      "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY.",
    );
  }

  if (response.status === 429) {
    throw new EnhanceError(
      "RateLimitError",
      "The prompt-enhancement service is rate limited. Try again shortly.",
    );
  }

  if (!response.ok) {
    // 5xx, plus 400/404 (unknown model, bad body): all provider-side.
    throw new EnhanceError(
      "ProviderError",
      `The prompt-enhancement request failed (HTTP ${response.status}).`,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (cause) {
    throw new EnhanceError(
      "ProviderError",
      "The prompt-enhancement response was not valid JSON.",
      cause,
    );
  }

  const text = readTextContent(payload);
  if (!text) {
    throw new EnhanceError(
      "ProviderError",
      "The prompt-enhancement response contained no text.",
    );
  }

  return {
    enhanced: stripWrapperQuotes(text).slice(0, MAX_ENHANCED_CHARS),
    original: prompt,
  };
}
