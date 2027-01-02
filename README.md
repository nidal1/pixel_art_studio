# Pixel Art Studio

A small, dark-first pixel-art workspace built with Next.js 15 (App Router),
TypeScript, Tailwind CSS v4 and shadcn/ui.

## For AI Agents

> Read AGENTS.md first before any task. It contains current state, stack, folder structure, DB schema, API shape, and rules.

## Stack

| Tool         | Version | Notes                                            |
| ------------ | ------- | ------------------------------------------------ |
| Next.js      | 15      | App Router, React Server Components              |
| React        | 19      |                                                  |
| TypeScript   | 5.9     | `strict` mode, `@/*` path alias to the repo root |
| Tailwind CSS | 4       | CSS-first config in `app/globals.css`            |
| shadcn/ui    | latest  | `new-york` style, neutral base, CSS variables    |
| ESLint       | 9       | `next/core-web-vitals` + `next/typescript`       |
| Prettier     | 3       | With `prettier-plugin-tailwindcss`               |
| Prisma       | 6       | SQLite locally, any Prisma datasource later      |
| sharp        | 0.35    | Post-processing + PNG encoding (server only)     |
| fflate       | 0.8     | Client-side ZIP for the Split & Rigging export   |

## Getting started

```bash
npm install
npm run db:migrate    # create prisma/dev.db and apply migrations
npm run db:seed       # dev user (40 credits) + sample project/character
npm run dev           # http://localhost:3000
```

Other scripts:

```bash
npm run build         # production build
npm run lint          # ESLint
npm run typecheck     # tsc --noEmit
npm run typecheck:scripts  # type-check prisma/seed.ts
npm run format        # Prettier
npm run format:check  # fail if anything is unformatted
```

If `npm` reports `EPERM` on its cache while a sandbox is active, point it at a
project-local cache: `npm_config_cache=./.npm-cache npm install`.

## Database (Prisma + SQLite)

`prisma/schema.prisma` holds the data model; `DATABASE_URL` (copy
`.env.example` to `.env`) points at `file:./prisma/dev.db`.

```bash
npm run db:generate   # regenerate the client after changing schema.prisma
npm run db:migrate    # prisma migrate dev - create/apply a migration
npm run db:push       # prisma db push - sync without a migration (prototyping)
npm run db:seed       # prisma db seed - idempotent seed data
npm run db:studio     # prisma studio - browse the data in a browser UI
```

Models: `User` → `Project` → `Character` → `Asset`, plus `Generation` records each
call made through the API (`model: pixellab-pixflux` or `mock`) and `Animation`
rows (4-frame animation metadata, frames JSON, source asset, provider/model,
optional one-to-one `Generation`). The client is a singleton (`lib/prisma.ts`) so
hot reload doesn't open a new connection per request.

There is no auth yet: every request is attributed to the seeded
`dev@pixellab.local` user (`CREDITS.devUserEmail` in `lib/credits.ts`), so run
the seed before generating characters. Each successful generation costs one credit and
writes a `Generation`, a `Character` and an `Asset` row in one transaction; a failed
provider call charges nothing.

**Moving to Postgres/Supabase:** change `provider` in `prisma/schema.prisma`,
set `DATABASE_URL` to the Postgres URL, run `npm run db:migrate`, and you're
done. The schema uses only portable types (no SQLite-only features) plus a
guarded credit decrement that behaves the same on both engines.

### API

`POST /api/generate/character` - body `{ "prompt": string, "size": 16 | 32 | 64,
"palette": "PICO-8" | "SWEETIE-16" | "Custom", "projectId"?: string }` (the
project defaults to the most recent one). Returns `201` with `{ imageUrl,
creditsLeft, provider, ... }`, where `provider` is `"pixellab"` or `"mock"`;
`400` invalid input, `402` out of credits, `404` unknown project, `502` when the
image provider fails (nothing charged), `503` when the database has not been
seeded. One credit is charged only after the image exists.

### Enhance with AI (optional)

The prompt field has an **Enhance with AI** button that asks Claude to rewrite your
short idea into one detailed pixel-art prompt. It is completely optional: ignore it
and Generate works exactly as before.

- **Free**: no credits are charged, and no `Generation` / `Character` / `Asset` rows
  are written. It only rewrites text.
- **Text only**: Claude does _not_ generate images. Images come from PixelLab
  (`lib/pixellab.ts`) when `PIXELLAB_API_KEY` is set, otherwise the mock sprite
  (`public/placeholder-sprite.svg`).
- **Server only**: the key is read in `lib/ai-config.ts` and used by
  `lib/claude-enhance.ts` from the route handler. It is never sent to the browser.

Enable it by adding your key to `.env`:

```bash
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-haiku-4-5   # optional; cheapest sensible default
```

Restart `npm run dev` afterwards. Without a key the button stays disabled and shows
`Add ANTHROPIC_API_KEY in .env to enable Enhance with AI`; with a bad key it shows
`Enhance failed, you can still use your original prompt` and keeps your text.

Flow: type a prompt -> **Enhance with AI** -> preview card (`AI Suggestion:`) ->
**Use this prompt** replaces the textarea, **Keep original** discards it.

`POST /api/enhance-prompt` - body `{ "prompt": string, "size": 32 | 64,
"palette": "PICO-8" | "SWEETIE-16" | "Custom" }` (prompt 3-500 chars). Returns `200`
with `{ original, enhanced, model }`; `400` invalid input, `502` provider failure,
`503` `{ error, isConfigured: false }` when `ANTHROPIC_API_KEY` is missing.

### Image generation with PixelLab (optional)

With a `PIXELLAB_API_KEY` in `.env`, Generate calls PixelLab PixFlux and stores
the returned PNG. Without a key the app falls back to the mock sprite
(`public/placeholder-sprite.svg`), so local development never needs an account.

- **Endpoint**: `POST https://api.pixellab.ai/v2/create-image-pixflux`, auth
  `Authorization: Bearer <PIXELLAB_API_KEY>`, body
  `{ description, image_size: { width, height }, no_background: true }`. The
  response is `{ image: { type: "base64", base64, format } }`. The contract was
  taken from `https://api.pixellab.ai/v2/openapi.json`, not guessed.
- **Key**: create an account and copy the token at
  <https://www.pixellab.ai/account>, then add:

  ```bash
  PIXELLAB_API_KEY=...
  ```

  Server-only: never prefix it with `NEXT_PUBLIC_`. It is read in
  `lib/pixellab-config.ts` and used in `lib/pixellab.ts`.

- **Prompt tail**: your text plus `pixel art sprite, full body, centered, side
view, transparent background, 32x32, palette PICO-8, crisp pixels, no text,
no watermark`.
- **Credits only on success**: the provider call runs _before_ the database
  transaction. On 401/402/422/429/5xx/timeout the API returns `502`
  `Image generation failed, credits not charged` and writes no
  `Generation` / `Character` / `Asset` rows.
- **16 px for now**: PixFlux needs a 32x32 minimum canvas, so a 16x16 request
  is generated on a 32x32 canvas and then downscaled to a true 16x16 by the
  post-processing pipeline (`lib/post-process.ts`) before it is stored.
- **Post-processing**: every real PixFlux image runs through
  `lib/post-process.ts` before the credit transaction: nearest-neighbour
  resize to the exact `size` x `size`, nearest-colour palette quantisation
  for `PICO-8` / `SWEETIE-16` (`Custom` is left untouched) with transparent
  pixels skipped, then a PNG encode with alpha preserved. If the pipeline
  fails the API returns `500` `Image processing failed, credits not charged`
  and writes no rows. The mock SVG is a placeholder, not a bitmap, so it skips
  the pipeline.
- **Storage**: the PNG is stored inline as a `data:image/png;base64,...` URL in
  `Asset.imageUrl` for the MVP (no object store yet).
- **UI**: the result panel renders the real sprite with
  `image-rendering: pixelated` and a `PixelLab` / `Mock` badge; a 502 keeps your
  prompt in place.

### Post-processing

`lib/post-process.ts` (server-only, `sharp`) turns the raw provider image into
a game-ready sprite. Each step is exported separately so it can be tested in
isolation:

- `decodeImageToRgba` - decode a PNG / data URL into a raw RGBA buffer.
- `resizeNearest` - nearest-neighbour resize to the exact requested size
  (32x32 PixFlux canvas -> true 16x16, no blur, alpha untouched).
- `quantizeToPalette` - snap every opaque pixel to the nearest colour of the
  selected palette (squared Euclidean RGB distance). `PICO-8` and `SWEETIE-16`
  are built in; `Custom` skips quantisation; fully transparent pixels are
  skipped.
- `encodePng` - encode the RGBA image back to a PNG with alpha preserved.
- `postProcessPng` - decode -> resize -> quantise -> encode, returns the PNG
  bytes plus the processed `RgbaImage`.
- `buildSpriteSheet` - lay frames out in a single row with no padding
  (`width = frameSize * count`). Accepts one `RgbaImage` (existing single-frame
  callers behave identically, with `frameCount` repeating it) or an array of
  same-sized square frames for animation export.

It is wired into `lib/generation.ts` _before_ the credit transaction, so a
pipeline failure returns `500` `Image processing failed, credits not charged`
with no `Generation` / `Character` / `Asset` rows. The mock SVG skips the
pipeline.

### Export

Every generated sprite can be downloaded from the result panel (or, on page
load, the newest stored asset). Export is **free**: no credits are charged and
PixelLab is never called - the route reads the stored `Asset` row and re-runs
the post-process pipeline on its data URL (idempotent, so older rows still
export at the `Character` size / palette).

`GET /api/export/[assetId]?format=png|spritesheet|json` (dynamic, dev-user
scoped; missing `format` defaults to `png`):

| Format        | Response                                                                                                              | Filename                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `png`         | `image/png`, exact `size` x `size`, transparent background, `Content-Disposition: attachment`                         | `{character}-{size}x{size}.png`             |
| `spritesheet` | `image/png`, frames laid out in a row with no padding (`width = size * frames`, 1 frame for now), ready for animation | `{character}-{size}x{size}-spritesheet.png` |
| `json`        | `{ character, size, palette, prompt, provider, model, frameWidth, frameHeight, frames: [{ x, y, w, h }], createdAt }` | `{character}-{size}x{size}.json`            |

Errors:

- `404` `{ error: "Asset not found." }` - unknown or unowned asset id.
- `400` `{ error: "Unsupported export format \"gif\". Use png, spritesheet, json." }` - unknown format.
- `400` `{ error: "Export PNG requires a real generated sprite" }` - asset is
  the mock SVG placeholder (mock assets can still be exported as `json`).
- `503` when the database has not been seeded.

The JSON `provider` / `model` are derived from the stored asset:
`pixellab` / `pixellab-pixflux` for real PixFlux images, `mock` / `mock` for
placeholder assets.

### Split & Rigging (Step 1 - manual, free, no AI)

`/dashboard/split` (sidebar: **Split & Rigging**) splits the newest stored
character sprite into body parts for rigging in Godot, Unity or Aseprite:

- **Free and local**: everything happens in the browser with Canvas. No
  credits, no PixelLab calls, no AI, and no database writes - joint positions
  live in React state only for now (TODO later: persist a Rig in the DB).
- **Source sprite**: the server page loads the newest real generated sprite
  (`getLatestSplitAsset` in `lib/queries.ts`, falling back to the newest mock
  asset). With nothing stored it shows **Generate a character first** with a
  link to `/dashboard/canvas`.
- **Mixamo-style joints**: 13 draggable points over a pixelated, checkerboard
  preview. Drag with mouse or touch; coordinates are clamped to 0-100% of the
  canvas. Defaults (front T-pose, % of canvas): `neck` (50,28),
  `shoulder_left` (35,32), `shoulder_right` (65,32), `elbow_left` (22,45),
  `elbow_right` (78,45), `wrist_left` (12,58), `wrist_right` (88,58),
  `hips` (50,55), `knee_left` (42,75), `knee_right` (58,75),
  `ankle_left` (42,95), `ankle_right` (58,95), `head_top` (50,5). The joint
  list beside the preview has a **Reset** button; labels show on hover or when
  selected.
- **Bones**: lines for `head_top-neck`, `neck-shoulder_left/right`,
  `shoulder-elbow-wrist` on both sides, `neck-hips`, and `hips-knee-ankle` on
  both sides.
- **Toggles**: **Show bones**, **Show mask**, **Show original**.
- **Optional zoom** (checkbox **Enable zoom**, off by default): when on, shows
  `-` / `+` / **Fit** controls with `Fit`, `100%`, `150%`, `200%`, `300%`,
  `400%` levels and Ctrl/Cmd + wheel zooming over the preview. Off: preview
  stays at Fit exactly as before, controls are hidden, Ctrl/Cmd + wheel is
  ignored, and unchecking resets zoom to Fit. Zoom only scales the preview
  plane and never changes joint positions, mask counts or `rig.json`.
- **Optional mirroring** (checkbox **Mirror joints**, off by default): when
  on, dragging a `*_left` / `*_right` joint mirrors its partner
  (`x = 100 - x`, same `y`); center joints (`neck`, `hips`, `head_top`) lock
  `x = 50%`; **Flip horizontal** becomes enabled and the **Flipped** badge
  appears after a flip. Flipping mirrors the actual sprite pixels, mask,
  preview, part thumbnails and ZIP PNGs horizontally (in addition to the
  joints and pivots): left/right limb pixel counts swap (`arm_left` ↔
  `arm_right`, `leg_left` ↔ `leg_right`; `head` and `torso` counts stay).
  Every PNG in the flipped ZIP is a horizontal mirror of an original PNG:
  `head.png` / `torso.png` mirror their originals, while `arm_left.png` is the
  mirror of the original `arm_right.png` (and vice versa, same for the legs),
  so the flipped sprite is the exact mirror image with the same filenames,
  canvas size and part totals. Flipping back restores the original pixels,
  joints, counts and ZIP PNGs byte-for-byte (`rig.json` differs only in
  `createdAt`). The stored asset and database are never modified. Off: joints
  drag freely again; unchecking
  mirroring does not move any joint back, and the Flipped badge stays until
  you flip back.
- **Mask algorithm** (`lib/split-mask.ts`, pure and client-safe): every opaque
  pixel (`alpha > 10`) is assigned to the part whose bone segment is nearest
  (point-to-segment distance); transparent pixels stay unassigned. Parts:
  `head` (`head_top-neck`), `torso` (`neck-hips`), `arm_left` /
  `arm_right` (`shoulder-elbow` + `elbow-wrist`), `leg_left` / `leg_right`
  (`hips-knee` + `knee-ankle`). The mask preview overlays each part with a
  distinct translucent colour and a legend with pixel counts.
- **Parts preview**: 6 full-canvas transparent PNG thumbnails
  (`head`, `torso`, `arm_left`, `arm_right`, `leg_left`, `leg_right`).
- **Holes are expected**: the nearest-bone cut leaves gaps along some edges;
  fix them manually in Aseprite or Godot. AI completion of the parts
  (inpainting) is Step 2 and is not built yet.
- **Download Parts ZIP**: `{slug}-{size}x{size}-parts.zip` contains
  `head.png`, `torso.png`, `arm_left.png`, `arm_right.png`, `leg_left.png`,
  `leg_right.png` (each exact original size, transparent, only that part) and
  `rig.json`:

  ```json
  {
    "character": "white hair boy with",
    "size": 32,
    "palette": "PICO-8",
    "assetId": "...",
    "joints": { "neck": { "x": 16, "y": 9 }, "...": { "x": 0, "y": 0 } },
    "bones": [{ "from": "head_top", "to": "neck", "part": "head" }],
    "parts": [
      { "name": "head", "file": "head.png", "pivot": { "x": 16, "y": 9 } }
    ],
    "createdAt": "2026-12-18T00:00:00.000Z"
  }
  ```

  Joints are integer pixels (`0..size-1`). Pivots: `head` = `neck`,
  `torso` = `hips`, `arm_left` = `shoulder_left`, `arm_right` =
  `shoulder_right`, `leg_left` = hips offset to the knee side
  (`{ x: knee_left.x, y: hips.y }`), `leg_right` = `{ x: knee_right.x, y: hips.y }`.

Code: `app/(dashboard)/dashboard/split/page.tsx` (server page),
`components/dashboard/split-editor.tsx` (client editor), `lib/split-mask.ts`
(mask engine + `rig.json` builder) and `getLatestSplitAsset` in
`lib/queries.ts`. ZIP creation uses `fflate` (MIT). Split Step 2 (AI inpaint /
persist rig) is **Todo Later** and not built.

### Animation (Phase 2 - Slice 0 mock only)

`/dashboard/animate` (sidebar: **Animate**) turns the newest real stored raster
sprite (`data:image/...`; no mock fallback, empty state **Generate a character
first** → `/dashboard/canvas`) into a 4-frame animation. **Slice 0 is mock
only:** even when `PIXELLAB_API_KEY` is set, every run uses the mock provider
and never calls PixelLab or checks its balance.

- **Actions:** Idle / Walk / Run / Attack. Shared labels and motion prompt
  defaults live in `lib/animation-options.ts` (e.g. idle `idle, in place, side
view, facing right`, attack `attack, casting lightning forward, side view,
facing right`). **Frames:** fixed at 4 (`ANIMATION_FRAME_COUNT`). **FPS:**
  select 4 / 6 / 8 / 12, default 8. **Direction:** read-only "From source
  sprite" (`Animation.direction = "side"`).
- **Mock frames:** four `{ "type": "mock", "index": 0..3 }` descriptors stored
  in `Animation.framesJson`; preview, frame strip and player render the existing
  `/placeholder-sprite.svg` with a per-frame bob offset so Play/Pause visibly
  moves. No rasterisation of the mock SVG, no PixelLab call, `provider: "mock"`,
  `model: "mock"`.
- **Credits:** 2 app credits per animation (`CREDITS.animationCost`); charged
  only after validation succeeds, inside one transaction with the `Generation`
  row (`model: "mock"`, `cost: 2`, `status: "done"`, `prompt: action`) and the
  `Animation` row. Any validation failure (400/404/402/503) writes no rows and
  charges nothing. Mock runs cost the same 2 credits as real runs will.
- **UI player:** Play/Pause button, 4-thumbnail frame strip with the current
  frame highlighted, click a thumbnail to scrub (pauses on that frame), label
  `4 frames · 8 FPS`, **Mock** badge, credits left.
- **API:**
  - `POST /api/generate/animation` - body `{ action, fps?, sourceAssetId? }`.
    Returns `201` `{ animationId, generationId, sourceAssetId, characterId,
action, frameCount, fps, direction, size, palette, provider: "mock",
model: "mock", frames: [{ type: "mock", index }], creditsLeft }`.
    Errors: `400` invalid action/fps/source, `402` not enough credits, `404`
    unknown/missing source asset, `503` unseeded DB, `500` unexpected.
  - `GET /api/export/animation/[animationId]?format=json|spritesheet|gif` -
    free, `force-dynamic`, dev-user scoped. `json` works for mock and returns
    `{ character, size, palette, animation, frames, fps, direction, provider,
model, frameWidth, frameHeight, sheetWidth, sheetHeight,
frameRects: [{ index, x, y, w, h, delayMs }], createdAt }` with
    `delayMs = round(1000 / fps)`. `spritesheet` / `gif` return `400`
    `Export requires a real generated animation` for mock animations. UI export
    buttons: **Download JSON** enabled; **Download Sprite Sheet** / **Download
    GIF** disabled with a hint for mock.
- **Roadmap:**
  - **Slice 0 (DONE):** mock vertical slice - DB `Animation`, options/credits,
    mock service + POST route, `/dashboard/animate` UI/player, mock JSON export,
    sidebar link.
  - **Slice 1 (later, requires explicit permission):** real PixelLab
    `POST https://api.pixellab.ai/v2/animate-with-text-v3` with the stored
    source PNG + action prompt, 4 frames, `no_background: true`, poll
    `GET /background-jobs/{job_id}` (30–180s), post-process frames
    (`postProcessPng`), credit only after success. No real call in Slice 0.
  - **Slice 2 (later):** sprite sheet + GIF export from real frames (add a
    small GIF encoder dependency), palette/transparency verification.
  - **Slice 3 (later):** 8 frames, extra actions, direction options / fallback
    (`animate-pixminimax` with explicit direction/view).
  - **Slice 4 (later):** rig-driven `animate-with-skeleton-v3` after Split rig
    persistence; Split Step 2 (AI inpaint) remains **Todo Later**.

Code: `app/(dashboard)/dashboard/animate/page.tsx`,
`components/dashboard/animate-editor.tsx`, `lib/animation-options.ts`,
`lib/animation.ts`, `lib/credits.ts` (`animationCost: 2`),
`lib/queries.ts` (`getLatestAnimatableAsset`), `app/api/generate/animation/route.ts`,
`app/api/export/animation/[animationId]/route.ts`.

## Project structure

```
app/
  layout.tsx              Root layout, fonts, ThemeProvider (dark default)
  globals.css             Tailwind v4 import + design tokens + pixel helpers
  page.tsx                Minimal landing page
  not-found.tsx           404
  (auth)/                 Authentication route group
    layout.tsx            Centered card layout
    login/page.tsx        Placeholder sign-in form
  (dashboard)/            App shell route group
    layout.tsx            SidebarProvider + sidebar + header
    dashboard/
      page.tsx            Overview (live counts + credits)
      canvas/page.tsx     Generate-character form
      split/page.tsx      Split & Rigging: manual joints, mask, parts ZIP (free)
      animate/page.tsx    Animation: 4-frame mock player + JSON export (Slice 0)
      palettes/page.tsx
      gallery/page.tsx
      settings/page.tsx   Theme switcher
  api/
    health/route.ts       GET /api/health
    generate/character/route.ts  POST /api/generate/character (PixelLab or mock)
    generate/animation/route.ts  POST /api/generate/animation (Slice 0 mock only)
    enhance-prompt/route.ts      POST /api/enhance-prompt (Claude, free)
    export/[assetId]/route.ts    GET /api/export/[assetId]?format=png|spritesheet|json (free)
    export/animation/[animationId]/route.ts  GET animation JSON / future spritesheet+GIF (free)
public/
  placeholder-sprite.svg  Mock image returned by the generate API
components/
  ui/                     shadcn/ui primitives
  dashboard/              Sidebar, header, page chrome, generate form, split editor, animate editor
  pixel-sprite.tsx        CSS-grid sprite
  theme-provider.tsx      Class-based dark/light/system theme
  theme-toggle.tsx
hooks/
  use-mobile.ts
lib/
  config.ts               App-wide constants & public nav
  utils.ts                `cn()`
  auth.ts                 Session placeholder
  prisma.ts               PrismaClient singleton
  generation.ts           Generation flow: provider call, post-processing, credits, DB writes
  post-process.ts         sharp pipeline: nearest resize, palette quantise, PNG, spritesheet (server only)
  split-mask.ts           Pure client-safe split mask engine: joints, nearest-bone mask, cutPart, rig.json
  animation-options.ts    Shared animation actions/prompts, frame count, FPS options, mock frame type
  animation.ts            Animation service: validation, credits, mock frames, Generation + Animation transaction
  character-options.ts    Sizes/palettes shared with the client form
  pixellab-config.ts      PixelLab key + endpoint config (server only)
  pixellab.ts             PixFlux client: request, errors, base64 (server only)
  credits.ts              Credit costs and the dev user id
  queries.ts              Read helpers for server components (incl. getLatestExportableAsset, getLatestSplitAsset, getLatestAnimatableAsset)
  placeholder-sprite.tsx  Inline SVG sprite shown for mock assets
scripts/
  prisma-env.mjs          db:* wrapper: loads .env, absolutises the SQLite URL
prisma/
  schema.prisma           Data model
  migrations/             SQL migrations (committed)
  seed.ts                 `npm run db:seed`
  dev.db                  Local SQLite database (git-ignored)
```

Route groups `(auth)` and `(dashboard)` do not affect URLs: `(dashboard)/dashboard/page.tsx`
serves `/dashboard`, `(auth)/login/page.tsx` serves `/login`.

## Theme

Dark mode is the default: `<html class="dark">` is rendered on the server and
`ThemeProvider` keeps the class in sync with a `studio-theme` localStorage key.

Design tokens live in `app/globals.css` under `:root` (deep navy surfaces,
amber primary, mint secondary, magenta accent) and are remapped to Tailwind
theme variables in the `@theme inline` block, so utilities like `bg-primary`
and `text-sidebar-foreground` work out of the box.

Pixel-art touches:

- `font-pixel` - Press Start 2P for headings/labels; body copy uses JetBrains Mono
- square-ish radii (`--radius: 0.125rem`) for chunky corners
- 8px pixel grid + top glow painted on `<body>`
- helpers: `.pixel-shadow`, `.pixel-shadow-primary`, `.pixel-dither`, `.pixel-blink`
- `<PixelSprite />` draws a sprite from an ASCII map with a CSS grid

## Adding shadcn/ui components

```bash
npx shadcn@latest add <component>
```

`components.json` points shadcn at `app/globals.css` and the `@/components`,
`@/lib/utils` aliases.

## Environment

Copy `.env.example` to `.env.local` when you need secrets. Environment files
other than the example are git-ignored.

| Variable            | Used by          | Notes                                                    |
| ------------------- | ---------------- | -------------------------------------------------------- |
| `DATABASE_URL`      | Next, Prisma     | `file:./prisma/dev.db` locally; a Postgres URL on deploy |
| `ANTHROPIC_API_KEY` | Enhance with AI  | Optional. Prompt rewriting only, never images            |
| `ANTHROPIC_MODEL`   | Enhance with AI  | Optional. Defaults to `claude-haiku-4-5`                 |
| `PIXELLAB_API_KEY`  | Image generation | Optional. PixFlux images; mock sprite when unset         |
