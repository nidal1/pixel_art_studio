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

Models: `User` → `Project` → `Character` → `Asset`, plus `Generation` records the
mock calls made through the API. The client is a singleton (`lib/prisma.ts`) so
hot reload doesn't open a new connection per request.

There is no auth yet: every request is attributed to the seeded
`dev@pixellab.local` user (`CREDITS.devUserEmail` in `lib/credits.ts`), so run
the seed before generating characters. Each generation costs one credit and
writes a `Generation`, a `Character` and an `Asset` row in one transaction.

**Moving to Postgres/Supabase:** change `provider` in `prisma/schema.prisma`,
set `DATABASE_URL` to the Postgres URL, run `npm run db:migrate`, and you're
done. The schema uses only portable types (no SQLite-only features) plus a
guarded credit decrement that behaves the same on both engines.

### API

`POST /api/generate/character` - body `{ "prompt": string, "size": 32 | 64,
"palette": "PICO-8" | "SWEETIE-16" | "Custom", "projectId"?: string }` (the
project defaults to the most recent one). Returns `201` with `{ imageUrl,
creditsLeft, ... }`; `400` invalid input, `402` out of credits, `404` unknown
project, `503` when the database has not been seeded. Swapping the mock for a
real provider only means replacing the placeholder asset in `lib/generation.ts`.

### Enhance with AI (optional)

The prompt field has an **Enhance with AI** button that asks Claude to rewrite your
short idea into one detailed pixel-art prompt. It is completely optional: ignore it
and Generate works exactly as before.

- **Free**: no credits are charged, and no `Generation` / `Character` / `Asset` rows
  are written. It only rewrites text.
- **Text only**: Claude does _not_ generate images. Image generation is still the
  mock sprite (`public/placeholder-sprite.svg`); fal.ai / PixelLab come later.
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
      palettes/page.tsx
      gallery/page.tsx
      settings/page.tsx   Theme switcher
  api/
    health/route.ts       GET /api/health
    generate/character/route.ts  POST /api/generate/character (mock)
    enhance-prompt/route.ts      POST /api/enhance-prompt (Claude, free)
public/
  placeholder-sprite.svg  Mock image returned by the generate API
components/
  ui/                     shadcn/ui primitives
  dashboard/              Sidebar, header, page chrome, generate form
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
  generation.ts           Mock generator + validation (API + UI share it)
  credits.ts              Credit costs and the dev user id
  queries.ts              Read helpers for server components
  placeholder-sprite.tsx  Inline SVG sprite shown for mock assets
scripts
  prisma-env.mjs          db:* wrapper: loads .env, absolutises the SQLite URL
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

| Variable            | Used by         | Notes                                                    |
| ------------------- | --------------- | -------------------------------------------------------- |
| `DATABASE_URL`      | Next, Prisma    | `file:./prisma/dev.db` locally; a Postgres URL on deploy |
| `ANTHROPIC_API_KEY` | Enhance with AI | Optional. Prompt rewriting only, never images            |
| `ANTHROPIC_MODEL`   | Enhance with AI | Optional. Defaults to `claude-haiku-4-5`                 |
