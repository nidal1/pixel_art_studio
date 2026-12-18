import { getClaudeModel, isClaudeConfigured } from "@/lib/ai-config";
import { EnhanceError, enhancePrompt } from "@/lib/claude-enhance";
import {
  CHARACTER_PALETTES,
  CHARACTER_SIZES,
  type CharacterPalette,
  type CharacterSize,
} from "@/lib/character-options";

/** No caching, no credits, no DB writes: a pure prompt rewrite. */
export const dynamic = "force-dynamic";

const MIN_PROMPT_CHARS = 3;
const MAX_PROMPT_CHARS = 500;

/**
 * POST /api/enhance-prompt
 *
 * Body: { prompt: string, size: 16 | 32 | 64, palette: "PICO-8" | "SWEETIE-16" | "Custom" }
 *
 * Optional assist for the prompt field: Claude rewrites the text only. It is
 * free (no credits) and creates no Generation / Character / Asset rows. Image
 * generation still happens - as a mock - in /api/generate/character.
 *
 * 200 { original, enhanced, model }
 * 400 invalid input
 * 502 { error: "Enhance failed, try again" } provider failure
 * 503 { error, isConfigured: false } ANTHROPIC_API_KEY missing
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { prompt, size, palette } = body as Record<string, unknown>;

  if (typeof prompt !== "string") {
    return Response.json({ error: "`prompt` is required." }, { status: 400 });
  }

  const trimmed = prompt.trim();
  if (trimmed.length < MIN_PROMPT_CHARS) {
    return Response.json(
      { error: `\`prompt\` must be at least ${MIN_PROMPT_CHARS} characters.` },
      { status: 400 },
    );
  }

  if (trimmed.length > MAX_PROMPT_CHARS) {
    return Response.json(
      { error: `\`prompt\` must be ${MAX_PROMPT_CHARS} characters or less.` },
      { status: 400 },
    );
  }

  if (!CHARACTER_SIZES.includes(size as CharacterSize)) {
    return Response.json(
      { error: `\`size\` must be one of ${CHARACTER_SIZES.join(", ")}.` },
      { status: 400 },
    );
  }

  if (!CHARACTER_PALETTES.includes(palette as CharacterPalette)) {
    return Response.json(
      { error: `\`palette\` must be one of ${CHARACTER_PALETTES.join(", ")}.` },
      { status: 400 },
    );
  }

  if (!isClaudeConfigured()) {
    return Response.json(
      {
        error:
          "Prompt enhancement is not configured. Add ANTHROPIC_API_KEY in .env to enable Enhance with AI.",
        isConfigured: false,
      },
      { status: 503 },
    );
  }

  try {
    const { enhanced, original } = await enhancePrompt({
      prompt: trimmed,
      size: size as CharacterSize,
      palette: palette as CharacterPalette,
    });

    return Response.json({ original, enhanced, model: getClaudeModel() });
  } catch (error) {
    if (error instanceof EnhanceError && error.kind === "ConfigError") {
      return Response.json(
        { error: error.message, isConfigured: false },
        { status: 503 },
      );
    }

    // Log the kind only - never the key, never the provider payload.
    if (error instanceof EnhanceError) {
      console.error("Prompt enhancement failed:", error.kind);
    } else {
      console.error("Prompt enhancement failed:", "UnknownError");
    }

    return Response.json(
      { error: "Enhance failed, try again" },
      { status: 502 },
    );
  }
}
