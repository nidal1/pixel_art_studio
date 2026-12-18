import {
  CHARACTER_PALETTES,
  CHARACTER_SIZES,
  GenerationError,
  generateCharacter,
  type CharacterPalette,
  type CharacterSize,
} from "@/lib/generation";

/**
 * POST /api/generate/character
 *
 * Body: { prompt: string, size: 16 | 32 | 64, palette: "PICO-8" | "SWEETIE-16" | "Custom", projectId?: string }
 *
 * Uses PixelLab PixFlux when PIXELLAB_API_KEY is set and falls back to the mock
 * sprite when it is not. One credit is charged only after the image exists:
 * a provider failure returns 502 and leaves credits + rows untouched.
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

  const { prompt, size, palette, projectId } = body as Record<string, unknown>;

  if (typeof prompt !== "string" || !prompt.trim()) {
    return Response.json({ error: "`prompt` is required." }, { status: 400 });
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

  if (
    projectId !== undefined &&
    (typeof projectId !== "string" || !projectId.trim())
  ) {
    return Response.json(
      { error: "`projectId` must be a non-empty string when provided." },
      { status: 400 },
    );
  }

  try {
    const result = await generateCharacter({
      prompt,
      size: size as CharacterSize,
      palette: palette as CharacterPalette,
      projectId: typeof projectId === "string" ? projectId : undefined,
    });

    return Response.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof GenerationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    console.error("Character generation failed:", error);
    return Response.json(
      { error: "Could not generate character." },
      { status: 500 },
    );
  }
}
