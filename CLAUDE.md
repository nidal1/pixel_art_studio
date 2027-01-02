# Pixel Art Studio - AI Agent Memory

## Project

PixelLab clone: Web App that generates pixel-art game assets with AI for indie game devs.
Repo: pixel_art_studio | Location: C:\Users\user\Documents\pixel_art_studio

## Current State - UPDATED 2026-12-18

Phase 1 MVP: 7/7 DONE. Image generation (PixelLab PixFlux + mock fallback), post-processing, Export PNG / Sprite Sheet / JSON.
Phase 2.5 Split & Rigging: Step 1 DONE (manual client-side body-part split, Mixamo-style joints, parts ZIP + rig.json; free, no AI). Step 2 (AI inpaint completion + rig persistence) TODO LATER, not built.
Phase 2 Animation: Slice 0 MOCK DONE (DB Animation, /dashboard/animate, 2 credits, 4-frame player, mock JSON export; no PixelLab call even if key set). Endpoint decision: PixelLab POST /animate-with-text-v3, 4 frames, 2 app credits. Slice 1 real v3 (requires explicit permission), Slice 2 real sprite sheet + GIF, Slice 3 more options/direction, Slice 4 skeleton-v3 rig - all TODO LATER.
DONE: Setup Next.js, Design DB, Generate Character page, Credits system, Mock generation
DONE: Git repo initialized, commit 8bc21d3, AGENTS.md / CLAUDE.md / .cursor/rules/memory.mdc created, .env NOT committed, .gitignore fixed for .env + `*.db`, stray prisma/prisma/dev.db deleted
DONE: Git remote renamed to origin -> https://github.com/nidal1/pixel_art_studio.git
DONE: Fixed prisma.config.ts: when DATABASE_URL unset, CLI gets absolute path file:<project>/prisma/dev.db via path.join(process.cwd(), 'prisma', 'dev.db'). Prisma 6.19.3 ignores config datasource.url and reads env DATABASE_URL, and relative file: URLs resolve from CWD, which caused prisma/prisma/dev.db duplicate. .env keeps file:./prisma/dev.db for app runtime.
DONE: `db:*` scripts now load .env via scripts/prisma-env.mjs (no manual export; converts relative file: URL to absolute for the CLI)
DONE: Enhance with AI button - OPTIONAL, FREE, no credits, no DB rows. Claude (Anthropic) rewrites the prompt text ONLY; it never generates images (PixelLab does, or the mock)
DONE: ANTHROPIC_API_KEY + ANTHROPIC_MODEL in .env.example, lib/ai-config.ts (isClaudeConfigured), lib/claude-enhance.ts (server-only), POST /api/enhance-prompt (400 / 503 / 502 / 200)
DONE: Fixed lib/prisma.ts runtime SQLite path: relative DATABASE_URL converted to absolute at runtime, app no longer looks for prisma/prisma/dev.db (was 500 Unable to open database file)
DONE: Fixed placeholder sprite path, mock image no longer 404s (moved to public/placeholder-sprite.svg, which Next serves at /placeholder-sprite.svg)
DONE: Connect PixelLab PixFlux - POST https://api.pixellab.ai/v2/create-image-pixflux with Authorization Bearer PIXELLAB_API_KEY; lib/pixellab.ts (server-only client, typed errors), lib/pixellab-config.ts (isPixelLabConfigured), lib/character-options.ts (sizes/palettes shared with the client form)
DONE: PIXELLAB_API_KEY in .env.example; mock /placeholder-sprite.svg when the key is missing; 16px requests generate at 32px then get nearest-downscaled to 16x16 by post-processing; credits decrement ONLY after a successful image, 502 "Image generation failed, credits not charged" writes no rows
DONE: Connect PixelLab PixFlux - VERIFIED REAL generation on 2026-12-18 (test key): POST /api/generate/character returned 201, provider=pixellab, a real 32x32 PNG (880 bytes) stored as a data URL, credits 28 -> 27 (-1 only), 1 Generation + 1 Character + 1 Asset row, Generation.model="pixellab-pixflux", PixelLab usage 1 generation; UI result panel rendered it with the PixelLab badge. Also verified without a key -> provider=mock (credits -1) and with a fake key -> 502, credits and rows unchanged. Trial plan: 40 subscription generations total, 11 left at test time (2026-12-18, 14:1x UTC); the balance is shrinking with every real call - check GET https://api.pixellab.ai/v2/balance before any real run and record the new number + date here.
DONE: Stale mock copy fixed: canvas card subtitle now "Describe a character, PixelLab generates a pixel sprite for it." and the overview Credits card hint is "1 credit per generation". The "Mock" badge on the result panel stays - it tells the user when the fallback sprite was used.
DONE: Post-processing pipeline - lib/post-process.ts (server-only, sharp): decode -> nearest-neighbour resize to exact size x size (turns a 32x32 PixFlux canvas into a true 16x16) -> nearest-colour palette quantisation (PICO-8 / SWEETIE-16, Custom = untouched, transparent pixels skipped) -> PNG with alpha preserved. Each step exported: resizeNearest, quantizeToPalette, encodePng, postProcessPng, buildSpriteSheet. Wired into lib/generation.ts BEFORE the credit transaction; a pipeline failure is 500 "Image processing failed, credits not charged" with no rows. The mock SVG skips the pipeline on purpose (placeholder, not a bitmap). sharp declared in dependencies (was already installed as Next's optional dep).
DONE: Export API - GET /api/export/[assetId]?format=png|spritesheet|json (force-dynamic, free, never calls PixelLab, asset must belong to the dev user). png = exact Character size, transparent, filename "{character}-{size}x{size}.png"; spritesheet = 1 frame in a row, no padding, width = size * frames, "{character}-{size}x{size}-spritesheet.png"; json = { character, size, palette, prompt, provider, model, frameWidth, frameHeight, frames:[{x,y,w,h}], createdAt }. 404 unknown/unowned asset, 400 unknown format, 400 "Export PNG requires a real generated sprite" for mock assets (json still works), 503 unseeded. PNG/spritesheet re-run the pipeline on the stored data URL (idempotent) so old rows export at the Character size/palette.
DONE: Export UI - result panel shows Download PNG / Download Sprite Sheet / Download JSON (shadcn Button, outline, sm) for a fresh generation or the newest stored asset on page load (getLatestExportableAsset in lib/queries.ts, passed from canvas/page.tsx). No new page; Generate + Enhance + provider badge unchanged.
DONE: Phase 2.5 Split & Rigging Step 1 - manual split, FREE, no AI, no credits, no DB writes. Page app/(dashboard)/dashboard/split/page.tsx (server, force-dynamic) loads the newest real PixFlux asset via getLatestSplitAsset in lib/queries.ts (falls back to the newest mock asset; empty state "Generate a character first" + link to /dashboard/canvas) and passes assetId, imageUrl, size, palette, characterName to components/dashboard/split-editor.tsx. Sidebar nav link "Split & Rigging" (ScissorsIcon, /dashboard/split) added in components/dashboard/app-sidebar.tsx.
DONE: Split editor - components/dashboard/split-editor.tsx (client, Canvas only): responsive square pixelated preview on checkerboard, 13 draggable Mixamo-style joints (mouse + touch pointer events, clamped 0-100%, label on hover/selected, joint list beside preview + Reset), bones as lines, toggles Show bones / Show mask / Show original, mask legend with part names + pixel counts, 6 full-canvas transparent part thumbnails, [Download Parts ZIP] via fflate (zipSync). Joints live only in browser state for now - TODO persist Rig in DB later.
DONE: Split editor optional controls (checkboxes OFF by default, native checkbox + existing Label; no checkbox/switch component existed in components/ui): "Enable zoom" - ON shows [-] [%] [+] [Fit] controls (Fit/100/150/200/300/400%; 150-400% scrolls the plane, Ctrl/Cmd + wheel zooms with preventDefault); OFF hides controls, preview is Fit like fd182d1, wheel is ignored, and unchecking resets zoom to Fit. Zoom never changes joint %, mask counts or rig.json. "Mirror joints" - ON shows enabled [Flip horizontal] + Flipped badge; dragging left/right pair mirrors partner (x = 100 - x, same y), center joints (neck, hips, head_top) lock x = 50%; OFF disables Flip horizontal, free drag returns, unchecking does not move joints back, badge stays until flipped back. Flipped badge persists across unchecking Mirror/zoom. Reset clears flipped. Flip horizontal flips the actual pixels too: flipped state derives effectiveImageData = mirrored original imageData (flipImageDataHorizontally in split-editor.tsx) for preview, 6 thumbnails and ZIP PNG cuts, while the mask is computed in the original frame with flipJointsHorizontally(current joints) and then mirrored with left/right limb codes swapped (flipMaskHorizontally) so it is the exact horizontal mirror (the half-pixel bone grid is not mirror-symmetric, so recomputing on flipped pixels shifted counts). lib/split-mask.ts unchanged. Result: preview/mask/thumbnails/ZIP PNGs horizontally mirrored; limb counts swap exactly (arm_left<->arm_right, leg_left<->leg_right; head/torso stay); flipped ZIP PNGs = mirror of original PNGs (head/torso same name, arm_left = mirror of original arm_right etc., same filenames/size); rig.json joints/pivots follow flipped joints (on symmetric default rig joint values mirror to themselves; asymmetric joints verified changing, then restoring); flipping back restores original pixels/joints/counts/ZIP PNG bytes exactly (rig.json differs only createdAt). Stored asset/DB untouched.
DONE: Mask engine - lib/split-mask.ts (pure, client-safe, no server/DOM imports): parts head, torso, arm_left, arm_right, leg_left, leg_right. 13 joints as % of canvas: neck (50,28), shoulder_left (35,32), shoulder_right (65,32), elbow_left (22,45), elbow_right (78,45), wrist_left (12,58), wrist_right (88,58), hips (50,55), knee_left (42,75), knee_right (58,75), ankle_left (42,95), ankle_right (58,95), head_top (50,5). Mask: opaque pixels (alpha > 10) assigned to the part with the nearest bone segment (squared point-to-segment distance); transparent pixels unassigned (0); head = head_top-neck, torso = neck-hips, arm_left = shoulder_left-elbow_left + elbow_left-wrist_left, arm_right mirrored, leg_left = hips-knee_left + knee_left-ankle_left, leg_right mirrored (neck-shoulder connectors are drawn bones only, not mask segments). Exports: computePartMask, cutPart (full-canvas RGBA, transparent except that part), countPartPixels, jointsToPixels (0-100% -> integer px 0..size-1), buildRigJson, pivotForPart, DEFAULT_JOINTS, createDefaultJoints, RIG_BONES (12 bones), PART_MASK_SEGMENTS.
DONE: Parts ZIP export (free) - "{slug}-{size}x{size}-parts.zip" contains head.png, torso.png, arm_left.png, arm_right.png, leg_left.png, leg_right.png (each exact original size, transparent, only that part) + rig.json { character, size, palette, assetId, joints: {joint: {x,y}} in pixels, bones: [{from,to,part}], parts: [{name, file, pivot:{x,y}}], createdAt }. Pivots: head=neck, torso=hips, arm_left=shoulder_left, arm_right=shoulder_right, leg_left={x:knee_left.x, y:hips.y} (hips offset to knee side), leg_right={x:knee_right.x, y:hips.y}. Nothing persisted; holes at split edges are expected (fix in Aseprite/Godot).
DONE: Phase 2 Animation Slice 0 (MOCK ONLY) - research/design completed first: endpoint decision POST https://api.pixellab.ai/v2/animate-with-text-v3 (first_frame base64 <=256px, action, frame_count 4-16 even, no_background, seed, drift_threshold; async background_job_id -> poll GET /background-jobs/{job_id}; cost width*height*frames/65536 ceil, 32x32x4 = 1 PixelLab generation; no direction/view field). Skipped skeleton-v3 (18 humanoid joints vs our 13, 3 gen at 32x32x4, beta) and character-library endpoints (need PixelLab character_id). DB: new Animation model (characterId, sourceAssetId, action, frameCount, fps, direction default "side", framesJson String, provider, model, generationId unique optional, createdAt, indexes characterId/sourceAssetId; relations Character.animations, Asset.sourceAnimations, Generation.animation; migration 20270101192819_add_animation; portable, no enums/arrays). Options/credits: lib/animation-options.ts (actions idle/walk/run/attack with labels + motion prompt defaults "idle, in place, side view, facing right", walk/run cycles, attack "attack, casting lightning forward, side view, facing right"; ANIMATION_FRAME_COUNT=4; FPS 4/6/8/12 default 8; direction label "From source sprite"; mock frame type {type:"mock",index}); lib/credits.ts animationCost=2 (generationCost stays 1). Service lib/animation.ts + POST /api/generate/animation: validates action/fps/source asset belongs to dev user and imageUrl startsWith data:image/; credits >=2 else 402; MOCK ALWAYS (no PixelLab call even if PIXELLAB_API_KEY set; provider "mock", model "mock"; four {type:"mock",index} descriptors built from existing /placeholder-sprite.svg, no rasterisation); transaction after validation does guarded decrement 2 + Generation {prompt:action, model:"mock", cost:2, status:"done"} + Animation; failure no rows/no charge; response 201 {animationId, generationId, sourceAssetId, characterId, action, frameCount, fps, direction, size, palette, provider:"mock", model:"mock", frames, creditsLeft}. UI: app/(dashboard)/dashboard/animate/page.tsx (force-dynamic, empty state Generate a character first -> /dashboard/canvas, loads newest raster via getLatestAnimatableAsset in lib/queries.ts) + components/dashboard/animate-editor.tsx (source preview checkerboard pixelated, action buttons Idle/Walk/Run/Attack, Frames 4 disabled select, FPS select, Direction read-only "From source sprite", Generate animation button + "Costs 2 credits", pending "Animating…", Mock badge, credits left, player Play/Pause + 4 thumbnail frame strip current highlighted + click scrub + placeholder bob offsets, label "4 frames · 8 FPS", JSON export enabled, Sprite Sheet/GIF disabled with hint); sidebar FilmIcon "Animate" (/dashboard/animate) after Split & Rigging. Extend lib/post-process.ts buildSpriteSheet to accept RgbaImage | RgbaImage[] (array of same-sized square frames; single-frame caller behavior identical incl. frameCount repeat). Export GET /api/export/animation/[animationId]?format=json|spritesheet|gif: free, force-dynamic, dev-user scoped; json works for mock returning {character, size, palette, animation, frames, fps, direction, provider, model, frameWidth, frameHeight, sheetWidth, sheetHeight, frameRects [{index,x,y,w,h,delayMs}], createdAt} with delayMs=round(1000/fps); spritesheet|gif for mock return 400 "Export requires a real generated animation"; unknown id 404, bad format 400, unseeded 503. No GIF dependency added. No real PixelLab calls/balance checks; Split Step 2 remains Todo Later.
TODO LATER: Phase 2 Animation Slice 1 - wire real pixelLab POST /animate-with-text-v3 (only with explicit user permission; report balance + date after; update this file), post-process 4 frames with postProcessPng, verify actual returned frame count/transparency/usage; keep credit-on-success. Slice 2 - real frame sprite sheet + GIF export (add small GIF encoder dependency) and export tests. Slice 3 - 8 frames, more actions, direction options / fallback animate-pixminimax (explicit direction east/view side, 32x32x4 = 1 gen) if v3 direction drift. Slice 4 - rig-driven animate-with-skeleton-v3 after persisting Split rig and mapping 13 joints -> 18 humanoid/custom rig + motion poses. Split Step 2 (AI inpaint + persist Rig) is TODO LATER, do not build without explicit request.

## Stack - DO NOT CHANGE

- Next.js 15.5.29 (App Router) + React 19.1 + TypeScript 5.9 strict
- Tailwind CSS 4.3 CSS-first in app/globals.css
- shadcn/ui new-york, neutral base: button, card, separator, sheet, input, label, avatar, dropdown-menu, tooltip, sidebar, scroll-area, skeleton + use-mobile hook
- SQLite + Prisma locally. DATABASE_URL=file:./prisma/dev.db in .env
- Claude (Anthropic) via plain `fetch` to the Messages API - prompt enhancement ONLY, not images. ANTHROPIC_API_KEY + ANTHROPIC_MODEL in .env (server-only, never NEXT_PUBLIC_)
- PixelLab PixFlux = IMAGES (optional; mock sprite when PIXELLAB_API_KEY is missing). Claude = prompt text only. sharp = post-processing + export PNG. fflate = client-side ZIP for Split & Rigging parts export (MIT). NO Supabase yet, NO Stripe yet, NO real auth yet
- DO NOT upgrade to Next 16

## Folder Structure - READ BEFORE ANY TASK

app/layout.tsx, app/globals.css, app/page.tsx, app/not-found.tsx
app/(auth)/layout.tsx, app/(auth)/login/page.tsx -> serves /login
app/(dashboard)/layout.tsx
app/(dashboard)/dashboard/page.tsx, canvas/, split/, animate/, palettes/, gallery/, settings/ -> serve /dashboard/*
app/api/health/route.ts, app/api/generate/character/route.ts, app/api/generate/animation/route.ts, app/api/enhance-prompt/route.ts, app/api/export/[assetId]/route.ts, app/api/export/animation/[animationId]/route.ts
components/ui/ (shadcn - DO NOT TOUCH), components/dashboard/ (app-sidebar, app-header, page-header, placeholder-panel, generate-character-form.tsx, split-editor.tsx, animate-editor.tsx), components/ (pixel-sprite, theme-provider, theme-toggle)
hooks/use-mobile.ts
lib/config.ts, lib/utils.ts, lib/auth.ts (returns null), lib/prisma.ts, lib/generation.ts, lib/credits.ts, lib/queries.ts, lib/placeholder-sprite.tsx
lib/ai-config.ts (Claude key/model + isClaudeConfigured), lib/claude-enhance.ts (server-only prompt enhancement)
lib/pixellab-config.ts (PIXELLAB_API_KEY, endpoint, 60s timeout, 32px min canvas), lib/pixellab.ts (PixFlux client, typed errors, base64), lib/character-options.ts (CHARACTER_SIZES / CHARACTER_PALETTES shared with the client form)
lib/post-process.ts (server-only sharp pipeline: nearest resize, palette quantise, transparent PNG, spritesheet)
lib/split-mask.ts (pure client-safe Split & Rigging engine: DEFAULT_JOINTS, nearest-bone mask, cutPart, pivots, buildRigJson)
lib/animation-options.ts (shared client/server animation actions, labels, motion prompt defaults, frame count 4, FPS options 4/6/8/12 default 8, direction label, MockAnimationFrame type, guards)
lib/animation.ts (server-only animation service: validation, credits 2, mock frames descriptors, Generation + Animation transaction; Slice 1 TODO real animate-with-text-v3)
scripts/prisma-env.mjs (`db:*` wrapper: loads .env, absolutises the SQLite URL)
prisma/schema.prisma, prisma/seed.ts, prisma.config.ts, prisma/migrations/20261214161318_init/migration.sql, prisma/migrations/20270101192819_add_animation/migration.sql
.env.example (DATABASE_URL, ANTHROPIC_API_KEY, ANTHROPIC_MODEL, PIXELLAB_API_KEY - no real values)
public/placeholder-sprite.svg (mock sprite; public/ is the only dir Next serves verbatim, so this is /placeholder-sprite.svg - never put static assets in app/)

## Theme - DO NOT REDESIGN

- Dark by default, server renders <html class="dark">, ThemeProvider syncs `studio-theme` browser-storage key, Settings has Dark/Light/System switch
- Pixel-art look: Press Start 2P heading font, JetBrains Mono body, near-square corners, 8px pixel grid background, chunky offset shadows, dither patterns, blinking sprite
- Colours: deep navy background, amber primary, mint secondary, magenta accent. Basic light palette exists, linked by class.
- Landing page: minimal - header nav, sprite, title, tagline, 2 buttons.
- Dashboard: collapsible icon-mode sidebar (Overview, Canvas, Split & Rigging, Animate, Palettes, Gallery, Settings; Canvas has "NEW" badge), header with user menu, overview with placeholder stat cards + empty-state panel.

## DB Schema - See prisma/schema.prisma

User: id cuid, email unique, credits Int default 40, createdAt, projects relation
Project: id, name, styleReference String?, userId, user relation, characters relation
Character: id, name, prompt, size Int default 32, palette String default "PICO-8", projectId, project relation, assets relation
Asset: id, type String (character / animation / tileset / vfx), imageUrl String, spriteSheetUrl String?, jsonData String?, characterId String?, character relation
Generation: id, prompt String, model String default "mock", cost Int default 1, status String default "done", createdAt, animation relation Animation?
Animation: id cuid, characterId, character relation (onDelete Cascade), sourceAssetId, sourceAsset relation "AnimationSource" (onDelete Cascade), action String, frameCount Int, fps Int, direction String default "side", framesJson String (JSON array of frame descriptors), provider String ("mock" in Slice 0), model String ("mock"), generationId String? @unique, generation Generation? relation (onDelete SetNull), createdAt
Character.animations Animation[], Asset.sourceAnimations Animation[] @relation("AnimationSource")
Indexes: Project.userId, Character.projectId, Asset.characterId, Generation none, Animation.characterId, Animation.sourceAssetId, Animation.generationId unique. Portable types only, onDelete rules.
Seed (idempotent): dev@pixellab.local with 40 credits, project "Lightning Character", character "Lightning Boy" - white hair boy with lightning power, size 32, palette PICO-8.

## API - DO NOT BREAK RESPONSE SHAPE

POST /api/generate/character
Input: { prompt, size, palette, projectId }
Response 201: { characterId, generationId, assetId, projectId, projectName, size, palette, imageUrl, creditsLeft, provider: "pixellab" | "mock", providerUsage?: { type, usd?, generations? } }
Errors: 400 bad input, 402 no credits, 404 unknown project, 503 unseeded DB, 502 provider failure, 500 post-processing failure (credits NOT charged, no rows written)
Images: PixelLab configured -> generatePixelArt, then postProcessPng (nearest resize to exact size, palette quantise for PICO-8 / SWEETIE-16, skip for Custom, alpha kept) BEFORE the transaction; imageUrl = processed data:image/png;base64,... (MVP storage), Generation.model = "pixellab-pixflux". Not configured -> imageUrl = /placeholder-sprite.svg, model = "mock" (mock SVG skips the raster pipeline). lib/generation.ts does validation + credit check + image + one transaction that decrements credits and writes Generation + Character + Asset.
lib/prisma.ts = PrismaClient singleton cached on globalThis.
lib/credits.ts, lib/queries.ts = credit constants + dev-user lookup.

POST /api/enhance-prompt - OPTIONAL prompt rewrite, FREE
Input: { prompt, size, palette } (prompt 3-500 chars)
Response 200: { original, enhanced, model }
Errors: 400 invalid input, 502 { error: "Enhance failed, try again" }, 503 { error, isConfigured: false } when ANTHROPIC_API_KEY is missing
Never charges credits and NEVER writes Generation / Character / Asset rows. Route is force-dynamic (no caching).

GET /api/export/[assetId]?format=png|spritesheet|json - FREE, force-dynamic, dev-user scoped
png: exact Character size transparent PNG, attachment filename "{character}-{size}x{size}.png". spritesheet: 1 frame in a row, no padding, width = size * frames, "{character}-{size}x{size}-spritesheet.png" (ready for animation). json: { character, size, palette, prompt, provider, model, frameWidth, frameHeight, frames:[{x,y,w,h}], createdAt }.
Errors: 404 unknown or other-user asset, 400 unknown format, 400 { error: "Export PNG requires a real generated sprite" } for mock assets (json still 200), 503 unseeded.
Re-runs the post-process pipeline on the stored data URL (idempotent), so old rows export at the Character size/palette. Never charges credits and never calls PixelLab. lib/queries.ts getLatestExportableAsset feeds the canvas page's Export row.

POST /api/generate/animation - Phase 2 Animation Slice 0 (MOCK ONLY, free provider mock, app cost 2 credits)
Input: { action: "idle" | "walk" | "run" | "attack", fps?: 4 | 6 | 8 | 12 (default 8), sourceAssetId?: string }
Response 201: { animationId, generationId, sourceAssetId, characterId, action, frameCount: 4, fps, direction: "side", size, palette, provider: "mock", model: "mock", frames: [{ type: "mock", index: 0..3 }], creditsLeft }
Validation: action invalid 400; fps invalid 400; sourceAssetId provided must belong to dev user else 404; without id picks newest dev-user raster data:image asset, none -> 404; asset not data:image -> 400; unseeded 503; credits < 2 -> 402. ALWAYS mock provider/model; never calls PixelLab even with PIXELLAB_API_KEY set; frames are descriptors for /placeholder-sprite.svg, no rasterisation. Transaction after validation: guarded decrement 2 + Generation {prompt: action, model:"mock", cost:2, status:"done"} + Animation; failure writes no rows/charges nothing. lib/animation.ts service; lib/animation-options.ts shared options.

GET /api/export/animation/[animationId]?format=json|spritesheet|gif - FREE, force-dynamic, dev-user scoped
json (default): { character, size, palette, animation, frames, fps, direction, provider, model, frameWidth, frameHeight, sheetWidth, sheetHeight, frameRects: [{index,x,y,w,h,delayMs}], createdAt }, delayMs = max(1, round(1000/fps)).
spritesheet|gif: for mock animations return 400 { error: "Export requires a real generated animation" }; non-mock future 501 not implemented yet (Slice 2). 404 unknown/unowned animation, 400 unknown format, 503 unseeded. Never charges credits or calls PixelLab. No GIF dependency added Slice 0.

## AI Providers - Claude vs Image - DO NOT CONFUSE

- Claude (Anthropic) = TEXT ONLY: rewrites the character prompt in lib/claude-enhance.ts via POST https://api.anthropic.com/v1/messages (headers x-api-key + anthropic-version: 2023-06-01; body model, max_tokens 200, temperature 0.7, system, messages). 30s timeout. Errors: 401/403 -> AuthError, 429 -> RateLimitError, 5xx -> ProviderError, no key -> ConfigError. Server-only; the key is never sent to the browser.
- Images = PixelLab PixFlux: POST https://api.pixellab.ai/v2/create-image-pixflux, Authorization Bearer PIXELLAB_API_KEY, body { description, image_size: { width, height }, no_background: true }, response { image: { type: "base64", base64, format } }. 60s timeout, canvas = max(size, 32); lib/post-process.ts then nearest-neighbour downscales to the requested size (16px = true 16x16). 401/403 AuthError, 402 InsufficientCreditsError, 422 ValidationError, 429/529 RateLimitError, 5xx ProviderError, no key ConfigError. Never log the key, the prompt, or the response body.
- Enhance is optional: Generate works with no ANTHROPIC_API_KEY at all.

## UI - Generate Form

components/dashboard/generate-character-form.tsx = client form built from existing Input, Button, Label, Card.
Fields: prompt, size 16/32/64, palette PICO-8 / SWEETIE-16 / Custom, project, credits left, result panel with "SPRITE READY".
"Enhance with AI" (type="button", outline Button + WandSparkles) sits under the prompt: idle -> "Enhancing..." -> preview Card ("AI Suggestion:" + Use this prompt / Keep original). 503 -> hint + button disabled; 502 -> "Enhance failed, you can still use your original prompt"; Generate flow untouched.
Result panel: real sprite via img with image-rendering: pixelated, plus a "PixelLab" / "Mock" badge and the PixelLab usage when the API reports it; data URLs print as "data:image/png" instead of the whole string. Generate reads "Generating..." while pending. 502 -> "Generation failed, credits not charged, try again" and the prompt stays.
EXPORT row under the result panel (never while pending): Download PNG / Download Sprite Sheet / Download JSON -> window.location to /api/export/[assetId]?format=... Uses the fresh result, or latestAsset (newest stored asset via getLatestExportableAsset) on page load; hint "{size}x{size} · {palette} · free, no credits".

## UI - Split & Rigging (Phase 2.5 Step 1)

Route /dashboard/split (sidebar link "Split & Rigging", ScissorsIcon). Server page loads getLatestSplitAsset (newest real data:image/ asset for the dev user, else newest mock asset) and renders components/dashboard/split-editor.tsx. Empty state: "Generate a character first" + link to /dashboard/canvas.
Editor (client, Canvas only): square responsive checkerboard viewport containing a square sprite plane with pixelated canvas, 13 draggable joint handles (pointer events = mouse + touch, clamped 0-100%, label on hover/selected, z-index selected), joint list beside preview (percent values, click to select, Reset button), SVG bone lines, toggles Show bones / Show mask / Show original (mask off by default, bones + original on), optional checkboxes "Enable zoom" and "Mirror joints" (both OFF by default) with helper text, mask legend with part names + pixel counts, 6 part thumbnails (full-canvas transparent PNG data URLs, checkerboard), [Download Parts ZIP].
Optional controls: Enable zoom OFF = no zoom controls, preview Fit identical to fd182d1, Ctrl/Cmd + wheel ignored; ON = [-] [%] [+] [Fit] controls, levels Fit/100/150/200/300/400%, wheel zooms (non-passive listener, Ctrl/Cmd only), 150-400% scrolls and centers; uncheck resets to Fit. Zoom changes only viewport/plane scale, never joints/mask/rig. Mirror joints OFF = free drag, Flip horizontal disabled; ON = dragging a left/right joint sets partner to x = 100 - x same y, neck/hips/head_top lock x = 50% (x snaps to 50 when enabled), Flip horizontal swaps left/right pairs across the center, mirrors the source imageData for preview/thumbnails/ZIP cuts, mirrors the mask exactly with left/right limb codes swapped (computed in original frame; lib/split-mask.ts unchanged), flips rig joints/pivots, swaps arm/leg left-right counts, and toggles the Flipped badge; flipped ZIP PNGs are horizontal mirrors of the originals (limbs map to the opposite-side filename, same filenames/size); flipping back restores pixels/joints/counts/ZIP PNG bytes exactly (only rig.json createdAt differs). Unchecking Mirror leaves joints (and flipped pixels) where they are and keeps the Flipped badge until flipped back.
Flow: preview -> place joints -> toggle Show mask (colored overlay) + bones -> confirm -> Download Parts ZIP. Free, no credits, no PixelLab call, no AI, no DB writes; joints state only in browser (TODO persist Rig in DB later). Step 2 AI inpaint to complete parts is NOT built.
ZIP: "{slug}-{size}x{size}-parts.zip" = head.png, torso.png, arm_left.png, arm_right.png, leg_left.png, leg_right.png + rig.json (shape and pivots above). Mock SVG assets also work in the editor (drawn into a size x size canvas).

## UI - Animate (Phase 2 Slice 0 mock only)

Route /dashboard/animate (sidebar link "Animate", FilmIcon, after Split & Rigging). Server page force-dynamic loads newest real raster asset via getLatestAnimatableAsset in lib/queries.ts (no mock fallback; empty state "Generate a character first" + link /dashboard/canvas if none or unseeded) and passes asset + user credits to components/dashboard/animate-editor.tsx.
Editor (client): source sprite preview on checkerboard with pixelated img; action picker buttons Idle/Walk/Run/Attack (data-action-option, default idle); Frames select disabled fixed 4; FPS select 4/6/8/12 default 8; Direction read-only Input "From source sprite"; [Generate animation] button + "Costs 2 credits · 4 frames · 32×32" hint, pending "Animating…"; credits left; error alert. On 201 shows ANIMATION READY panel with Mock/PixelLab badge (Mock in Slice 0), action/size/palette, player stage with mock PlaceholderSprite bob offset per frame (MOCK_FRAME_OFFSETS [0,-6,0,6], data-active-frame), Play/Pause button (setInterval at result.fps, pauses on scrub), 4-thumbnail frame strip (current border-primary/aria-pressed, click scrub pauses frame; PlaceholderSprite), label "{frames} frames · {fps} FPS"; EXPORT row: Download JSON enabled (window.location to /api/export/animation/[id]?format=json), Download Sprite Sheet + Download GIF disabled with hint "Mock animation: JSON export only. Sprite sheet and GIF require a real generated animation."; router.refresh() after success updates credits.

## Character Reference - For All Future Generations

Main character: white hair boy, blue lightning power.
Lightning Attack - 4 phases: 1. Charging - sparks, 2. Power Up - big aura, 3. Attack - blast to the right, 4. Recovery - back to stance.
Walk Cycle - 4 frames, same character.
Future: Idle 4 frames, Jump 4 frames.
Style Lock: same palette, same outfit, same style for all assets.

## Roadmap

Phase 1 MVP (1 week) - 7/7 DONE: Setup, DB, Generate page, Credits, Enhance with AI (Claude prompt rewrite), image API (PixelLab PixFlux + mock fallback), Post-processing (nearest resize + palette quantise), Export PNG + Sprite Sheet + JSON. NEXT: Phase 2.5 Split & Rigging Step 2 (optional AI inpaint + persist rig) and Phase 2 Animation
Phase 2.5 Split & Rigging: Step 1 DONE - manual Mixamo-style joints, nearest-bone mask, 6 part thumbnails, parts ZIP (6 PNG + rig.json), client-only, free, no AI. Step 2 TODO (optional): AI inpaint to complete parts + persist rig in DB.
Phase 2 Animation: Slice 0 mock DONE (DB Animation, /dashboard/animate player play/pause + frame strip, 2 credits, mock JSON export). Endpoint decision POST /animate-with-text-v3, 4 frames first. TODO LATER: Slice 1 real animate-with-text-v3 (explicit permission required), Slice 2 real sprite sheet + GIF export, Slice 3 more actions/frames/direction, Slice 4 skeleton-v3 after Split rig persistence; 4 & 8 directions, Hurt/Death presets later
Phase 3 Tilesets & VFX (2 weeks): Wang tiles 16x16/32x32, Map Editor, Backgrounds side-scroller/top-down/parallax, VFX Fire/Lightning/Explosion/Slash, Items + UI sword/potion/health bar/buttons
Phase 4 Style Lock & Editor (2 weeks): Style Lock reference image, Palette Manager PICO-8/SWEETIE-16/Custom, Pixel Editor draw/erase/fill/onion skin, Inpainting, Aseprite Plugin + MCP for Claude Code / Cursor
Phase 5 Business & Launch (1 week): Pricing Free 40 gen / Pro $12 = 2000 gen / Studio $24 = 5000 gen, Stripe, Landing + Gallery, Commercial License, Launch on itch.io, Reddit r/gamedev, X

## Rules For AI Agents - MUST FOLLOW

1. NEVER re-initialize project. NEVER overwrite app/globals.css, app/layout.tsx, app/api/health/route.ts, components/ui/*, sidebar/header, theme-provider.
2. ALWAYS read AGENTS.md + prisma/schema.prisma + package.json BEFORE giving a prompt or writing code. ALWAYS check git status first.
3. ALWAYS run after changes: npm run typecheck, npm run lint (uses `eslint` directly, NOT `next lint` - next lint is deprecated), npm run format:check, npm run build. Also npm run typecheck:scripts if seed/scripts changed.
4. Keep code easy to migrate to Supabase/Postgres later: schema must work by only changing provider + DATABASE_URL.
5. NEVER commit .env. NEVER log API keys. NEVER expose keys to client components.
6. If API shape is unknown, STOP and ask for endpoint / auth header / request body / response field instead of inventing a fake API.
7. Sandbox note: sandbox blocks child processes. `next build` only succeeds with full access. On user machine, `npx next build` works normally. If npm reports EPERM on cache, use: npm_config_cache=./.npm-cache npm install
8. UPDATE THIS FILE at end of every task: move task DONE/DOING/TODO + update Current State date + add new files to Folder Structure + update API if changed.
9. Use existing shadcn components, existing theme, existing layout. No redesign without explicit request.
10. Claude = PROMPT ENHANCEMENT ONLY. NEVER use Claude/Anthropic for image generation; images come from PixelLab PixFlux (lib/pixellab.ts) or the mock sprite when PIXELLAB_API_KEY is missing. ANTHROPIC_API_KEY and PIXELLAB_API_KEY are server-only: never NEXT_PUBLIC_, never logged, never committed.
11. `db:*` scripts must keep using scripts/prisma-env.mjs (Prisma 6.19 ignores config datasource.url and does not read .env). Do not replace them with bare `prisma ...` calls.
12. NEVER spend PixelLab generations without the user's explicit permission. Every real `generatePixelArt` call costs 1 subscription generation (trial: 40 total, 11 left on 2026-12-18). For UI / flow checks use the existing stored rows (Asset.imageUrl data URLs + Generation.model="pixellab-pixflux") or run with `PIXELLAB_API_KEY` unset so the mock path is used. If a real call is authorized, do exactly the number asked for, then report `GET /v2/balance` and record the new balance + date here. The export route is free and does not count under this rule. Animation Slice 0 is MOCK ONLY: never call PixelLab or check balance for it, even when the key is set; Slice 1 real v3 also requires explicit permission and balance recording.
13. Post-processing stays a pure pipeline in lib/post-process.ts (resize -> quantise -> encode); do not rasterise the mock SVG or flatten transparency. sharp is a real dependency now - do not swap it for a hand-rolled PNG encoder. Animation mock frames are descriptors only ({type:"mock", index}); buildSpriteSheet accepts RgbaImage | RgbaImage[] and keeps single-frame behavior identical.
14. Split & Rigging Step 1 is client-only (Canvas + lib/split-mask.ts, fflate for ZIP): keep lib/split-mask.ts pure and client-safe (no server imports, no DOM globals in the mask/cut functions), no server image processing, no credits, no DB writes, no PixelLab calls. Do NOT build AI part completion / inpainting (Step 2) without an explicit request. Zoom and Mirror are optional checkboxes, OFF by default, and must not alter joints/mask/rig when untouched. Split Step 2 (AI inpaint + persist Rig) is Todo Later; Phase 2 Animation Slice 0 is mock-only and Slice 1-4 are Todo Later.

## Verify Commands

npm run build
npm run typecheck
npm run typecheck:scripts
npm run lint
npm run format:check
npm run db:migrate
npm run db:seed
npx prisma studio
curl -s -X POST localhost:3000/api/enhance-prompt -H "content-type: application/json" -d '{"prompt":"white hair boy","size":32,"palette":"PICO-8"}'

# WARNING: with PIXELLAB_API_KEY set these spend real PixelLab generations (1 each) - see rule 12

curl -s -X POST localhost:3000/api/generate/character -H "content-type: application/json" -d '{"prompt":"white hair boy","size":32,"palette":"PICO-8"}'

# free, no PixelLab call: curl -s -o out.png "localhost:3000/api/export/<assetId>?format=png"

# Split & Rigging is free, client-only, no PixelLab call: open http://localhost:3000/dashboard/split (uses the newest stored asset; Download Parts ZIP runs in the browser)

# Phase 2 Animation Slice 0 mock only (no PixelLab call): open http://localhost:3000/dashboard/animate; POST /api/generate/animation with {"action":"walk","fps":8} costs 2 app credits; GET /api/export/animation/<animationId>?format=json is free
