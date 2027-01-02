import { AnimationError, generateAnimation } from "@/lib/animation";

/**
 * POST /api/generate/animation
 *
 * Slice 0 (mock only). Body: { action: "idle" | "walk" | "run" | "attack",
 * fps?: 4 | 6 | 8 | 12, sourceAssetId?: string }.
 *
 * Always returns the mock provider (4 placeholder frame descriptors); never
 * calls PixelLab. Two app credits are charged only after validation succeeds,
 * inside the transaction that writes Generation + Animation. Errors: 400 bad
 * input, 402 not enough credits, 404 unknown/missing source asset, 503
 * unseeded DB, 500 unexpected failure.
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

  const { action, fps, sourceAssetId } = body as Record<string, unknown>;

  if (typeof action !== "string") {
    return Response.json(
      { error: "`action` must be one of idle, walk, run, attack." },
      { status: 400 },
    );
  }

  if (
    fps !== undefined &&
    (typeof fps !== "number" || !Number.isInteger(fps))
  ) {
    return Response.json(
      { error: "`fps` must be one of 4, 6, 8, 12." },
      { status: 400 },
    );
  }

  if (
    sourceAssetId !== undefined &&
    (typeof sourceAssetId !== "string" || !sourceAssetId.trim())
  ) {
    return Response.json(
      { error: "`sourceAssetId` must be a non-empty string when provided." },
      { status: 400 },
    );
  }

  try {
    const result = await generateAnimation({
      action,
      fps: fps as number | undefined,
      sourceAssetId:
        typeof sourceAssetId === "string" ? sourceAssetId : undefined,
    });

    return Response.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof AnimationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    console.error(
      "Animation generation failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return Response.json(
      { error: "Could not generate animation." },
      { status: 500 },
    );
  }
}
