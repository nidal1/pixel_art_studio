# Pixel Art Studio - AI Agent Memory

## Project

PixelLab clone: Web App that generates pixel-art game assets with AI for indie game devs.
Repo: pixel_art_studio | Location: C:\Users\user\Documents\pixel_art_studio

## Current State - UPDATED 2026-12-17

Phase 1 MVP: 6/7 tasks DONE.
DONE: Setup Next.js, Design DB, Generate Character page, Credits system, Mock generation
DONE: Git repo initialized, commit 8bc21d3, AGENTS.md / CLAUDE.md / .cursor/rules/memory.mdc created, .env NOT committed, .gitignore fixed for .env + `*.db`, stray prisma/prisma/dev.db deleted
DONE: Git remote renamed to origin -> https://github.com/nidal1/pixel_art_studio.git
DONE: Fixed prisma.config.ts: when DATABASE_URL unset, CLI gets absolute path file:<project>/prisma/dev.db via path.join(process.cwd(), 'prisma', 'dev.db'). Prisma 6.19.3 ignores config datasource.url and reads env DATABASE_URL, and relative file: URLs resolve from CWD, which caused prisma/prisma/dev.db duplicate. .env keeps file:./prisma/dev.db for app runtime.
DONE: `db:*` scripts now load .env via scripts/prisma-env.mjs (no manual export; converts relative file: URL to absolute for the CLI)
DONE: Enhance with AI button - OPTIONAL, FREE, no credits, no DB rows. Claude (Anthropic) rewrites the prompt text ONLY; image generation is STILL MOCK
DONE: ANTHROPIC_API_KEY + ANTHROPIC_MODEL in .env.example, lib/ai-config.ts (isClaudeConfigured), lib/claude-enhance.ts (server-only), POST /api/enhance-prompt (400 / 503 / 502 / 200)
DONE: Fixed lib/prisma.ts runtime SQLite path: relative DATABASE_URL converted to absolute at runtime, app no longer looks for prisma/prisma/dev.db (was 500 Unable to open database file)
DONE: Fixed placeholder sprite path, mock image no longer 404s (moved to public/placeholder-sprite.svg, which Next serves at /placeholder-sprite.svg)
DOING: Connect a real IMAGE API (fal.ai / PixelLab) - Claude is NOT used for images
TODO: Post-processing, Export PNG + Sprite Sheet + JSON

## Stack - DO NOT CHANGE

- Next.js 15.5.29 (App Router) + React 19.1 + TypeScript 5.9 strict
- Tailwind CSS 4.3 CSS-first in app/globals.css
- shadcn/ui new-york, neutral base: button, card, separator, sheet, input, label, avatar, dropdown-menu, tooltip, sidebar, scroll-area, skeleton + use-mobile hook
- SQLite + Prisma locally. DATABASE_URL=file:./prisma/dev.db in .env
- Claude (Anthropic) via plain `fetch` to the Messages API - prompt enhancement ONLY, not images. ANTHROPIC_API_KEY + ANTHROPIC_MODEL in .env (server-only, never NEXT_PUBLIC_)
- NO image API yet: mock sprite. NO Supabase yet, NO Stripe yet, NO real auth yet
- DO NOT upgrade to Next 16

## Folder Structure - READ BEFORE ANY TASK

app/layout.tsx, app/globals.css, app/page.tsx, app/not-found.tsx
app/(auth)/layout.tsx, app/(auth)/login/page.tsx -> serves /login
app/(dashboard)/layout.tsx
app/(dashboard)/dashboard/page.tsx, canvas/, palettes/, gallery/, settings/ -> serve /dashboard/*
app/api/health/route.ts, app/api/generate/character/route.ts, app/api/enhance-prompt/route.ts
components/ui/ (shadcn - DO NOT TOUCH), components/dashboard/ (app-sidebar, app-header, page-header, placeholder-panel, generate-character-form.tsx), components/ (pixel-sprite, theme-provider, theme-toggle)
hooks/use-mobile.ts
lib/config.ts, lib/utils.ts, lib/auth.ts (returns null), lib/prisma.ts, lib/generation.ts, lib/credits.ts, lib/queries.ts, lib/placeholder-sprite.tsx
lib/ai-config.ts (Claude key/model + isClaudeConfigured), lib/claude-enhance.ts (server-only prompt enhancement)
scripts/prisma-env.mjs (`db:*` wrapper: loads .env, absolutises the SQLite URL)
prisma/schema.prisma, prisma/seed.ts, prisma.config.ts, prisma/migrations/20261214161318_init/migration.sql
.env.example (DATABASE_URL, ANTHROPIC_API_KEY, ANTHROPIC_MODEL - no real values)
public/placeholder-sprite.svg (mock sprite; public/ is the only dir Next serves verbatim, so this is /placeholder-sprite.svg - never put static assets in app/)

## Theme - DO NOT REDESIGN

- Dark by default, server renders <html class="dark">, ThemeProvider syncs `studio-theme` browser-storage key, Settings has Dark/Light/System switch
- Pixel-art look: Press Start 2P heading font, JetBrains Mono body, near-square corners, 8px pixel grid background, chunky offset shadows, dither patterns, blinking sprite
- Colours: deep navy background, amber primary, mint secondary, magenta accent. Basic light palette exists, linked by class.
- Landing page: minimal - header nav, sprite, title, tagline, 2 buttons.
- Dashboard: collapsible icon-mode sidebar (Overview, Canvas, Palettes, Gallery, Settings; Canvas has "NEW" badge), header with user menu, overview with placeholder stat cards + empty-state panel.

## DB Schema - See prisma/schema.prisma

User: id cuid, email unique, credits Int default 40, createdAt, projects relation
Project: id, name, styleReference String?, userId, user relation, characters relation
Character: id, name, prompt, size Int default 32, palette String default "PICO-8", projectId, project relation, assets relation
Asset: id, type String (character / animation / tileset / vfx), imageUrl String, spriteSheetUrl String?, jsonData String?, characterId String?, character relation
Generation: id, prompt String, model String default "mock", cost Int default 1, status String default "done", createdAt
Indexes: Project.userId, Character.projectId, Asset.characterId. Portable types only, onDelete rules.
Seed (idempotent): dev@pixellab.local with 40 credits, project "Lightning Character", character "Lightning Boy" - white hair boy with lightning power, size 32, palette PICO-8.

## API - DO NOT BREAK RESPONSE SHAPE

POST /api/generate/character
Input: { prompt, size, palette, projectId }
Response 201: { characterId, generationId, assetId, projectId, projectName, size, palette, imageUrl, creditsLeft, isMock }
Errors: 400 bad input, 402 no credits, 404 unknown project, 503 unseeded DB, 502 provider failure (future), 500 post-processing failure (future)
Mock: imageUrl = /placeholder-sprite.svg, lib/generation.ts does validation + credit check + one transaction that decrements credits and writes Generation + Character + Asset.
lib/prisma.ts = PrismaClient singleton cached on globalThis.
lib/credits.ts, lib/queries.ts = credit constants + dev-user lookup.

POST /api/enhance-prompt - OPTIONAL prompt rewrite, FREE
Input: { prompt, size, palette } (prompt 3-500 chars)
Response 200: { original, enhanced, model }
Errors: 400 invalid input, 502 { error: "Enhance failed, try again" }, 503 { error, isConfigured: false } when ANTHROPIC_API_KEY is missing
Never charges credits and NEVER writes Generation / Character / Asset rows. Route is force-dynamic (no caching).

## AI Providers - Claude vs Image - DO NOT CONFUSE

- Claude (Anthropic) = TEXT ONLY: rewrites the character prompt in lib/claude-enhance.ts via POST https://api.anthropic.com/v1/messages (headers x-api-key + anthropic-version: 2023-06-01; body model, max_tokens 200, temperature 0.7, system, messages). 30s timeout. Errors: 401/403 -> AuthError, 429 -> RateLimitError, 5xx -> ProviderError, no key -> ConfigError. Server-only; the key is never sent to the browser.
- Images = STILL MOCK (/placeholder-sprite.svg). Future: fal.ai or PixelLab for images. There is NO Muse Image API in this project.
- Enhance is optional: Generate works with no ANTHROPIC_API_KEY at all.

## UI - Generate Form

components/dashboard/generate-character-form.tsx = client form built from existing Input, Button, Label, Card.
Fields: prompt, size 16/32/64, palette PICO-8 / SWEETIE-16 / Custom, project, credits left, result panel with "SPRITE READY".
"Enhance with AI" (type="button", outline Button + WandSparkles) sits under the prompt: idle -> "Enhancing..." -> preview Card ("AI Suggestion:" + Use this prompt / Keep original). 503 -> hint + button disabled; 502 -> "Enhance failed, you can still use your original prompt"; Generate flow untouched.
app/(dashboard)/dashboard/canvas/page.tsx shows the form. app/(dashboard)/dashboard/page.tsx shows real counts + credits.

## Character Reference - For All Future Generations

Main character: white hair boy, blue lightning power.
Lightning Attack - 4 phases: 1. Charging - sparks, 2. Power Up - big aura, 3. Attack - blast to the right, 4. Recovery - back to stance.
Walk Cycle - 4 frames, same character.
Future: Idle 4 frames, Jump 4 frames.
Style Lock: same palette, same outfit, same style for all assets.

## Roadmap

Phase 1 MVP (1 week) - DONE mostly: Setup, DB, Generate page, Post-processing, Export, Credits, Enhance with AI (Claude prompt rewrite). Images = fal.ai / PixelLab later (still mock now)
Phase 2 Animation (2 weeks): PixelLab API, Auto-Rig, Presets Idle/Walk/Run/Attack/Hurt/Death, Canvas Preview Play/Pause/FPS, 4 & 8 directions, Export GIF + Sprite Sheet for Godot/Unity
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
10. Claude = PROMPT ENHANCEMENT ONLY. NEVER use Claude/Anthropic for image generation; images are the mock until fal.ai or PixelLab is wired in. Keep .env free of real keys; ANTHROPIC_API_KEY is server-only.
11. `db:*` scripts must keep using scripts/prisma-env.mjs (Prisma 6.19 ignores config datasource.url and does not read .env). Do not replace them with bare `prisma ...` calls.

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
curl -s -X POST localhost:3000/api/generate/character -H "content-type: application/json" -d '{"prompt":"white hair boy","size":32,"palette":"PICO-8"}'
