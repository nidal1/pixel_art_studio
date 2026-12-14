/**
 * GET /api/health — liveness probe.
 *
 * Placeholder API surface: add route handlers under app/api/<resource>/route.ts.
 */
export function GET() {
  return Response.json({
    status: "ok",
    service: "pixel-art-studio",
    timestamp: new Date().toISOString(),
  });
}
