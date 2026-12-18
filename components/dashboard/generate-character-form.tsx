"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CoinsIcon,
  DownloadIcon,
  SparklesIcon,
  WandSparklesIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CHARACTER_PALETTES,
  CHARACTER_SIZES,
  type CharacterPalette,
  type CharacterSize,
} from "@/lib/character-options";
import { PlaceholderSprite } from "@/lib/placeholder-sprite";
import type { LatestExportableAsset } from "@/lib/queries";

type ProjectOption = { id: string; name: string };

/** Shape of a successful POST /api/generate/character response. */
type GenerateResponse = {
  imageUrl: string;
  creditsLeft: number;
  characterId: string;
  generationId: string;
  assetId: string;
  projectId: string;
  projectName: string;
  size: number;
  palette: string;
  provider: "pixellab" | "mock";
  providerUsage?: {
    type: "usd" | "generations";
    usd?: number;
    generations?: number;
  };
};

/** Shape of a successful POST /api/enhance-prompt response. */
type EnhanceResponse = {
  original: string;
  enhanced: string;
  model: string;
};

type EnhanceState = "idle" | "loading" | "preview";

const selectClasses =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30";

export function GenerateCharacterForm({
  projects,
  initialCredits,
  latestAsset = null,
}: {
  projects: ProjectOption[];
  initialCredits: number;
  /** Newest stored character asset, so exports are available before generating. */
  latestAsset?: LatestExportableAsset | null;
}) {
  const router = useRouter();
  const [prompt, setPrompt] = React.useState("");
  const [size, setSize] = React.useState<CharacterSize>(32);
  const [palette, setPalette] = React.useState<CharacterPalette>("PICO-8");
  const [projectId, setProjectId] = React.useState("");

  const [isPending, setIsPending] = React.useState(false);
  const [result, setResult] = React.useState<GenerateResponse | null>(null);
  const [creditsLeft, setCreditsLeft] = React.useState<number>(initialCredits);
  const [error, setError] = React.useState<string | null>(null);

  // "Enhance with AI" is optional extra help for the prompt field: Claude only
  // rewrites the text. It never charges credits and never generates an image.
  const [enhanceState, setEnhanceState] = React.useState<EnhanceState>("idle");
  const [suggestion, setSuggestion] = React.useState<EnhanceResponse | null>(
    null,
  );
  const [enhanceNotice, setEnhanceNotice] = React.useState<string | null>(null);
  const [enhanceUnavailable, setEnhanceUnavailable] = React.useState(false);

  async function handleEnhance() {
    if (!prompt.trim() || enhanceState === "loading") return;

    setEnhanceState("loading");
    setEnhanceNotice(null);
    setSuggestion(null);

    try {
      const response = await fetch("/api/enhance-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, size, palette }),
      });

      const payload = (await response.json().catch(() => null)) as
        (EnhanceResponse & { error?: string; isConfigured?: boolean }) | null;

      if (response.status === 503) {
        setEnhanceUnavailable(true);
        setEnhanceNotice(
          "Add ANTHROPIC_API_KEY in .env to enable Enhance with AI",
        );
        setEnhanceState("idle");
        return;
      }

      if (!response.ok || !payload?.enhanced) {
        setEnhanceState("idle");
        setEnhanceNotice(
          response.status === 400 && payload?.error
            ? `${payload.error} You can still use your original prompt.`
            : "Enhance failed, you can still use your original prompt",
        );
        return;
      }

      setSuggestion(payload);
      setEnhanceState("preview");
    } catch {
      setEnhanceState("idle");
      setEnhanceNotice(
        "Enhance failed, you can still use your original prompt",
      );
    }
  }

  function handleUseSuggestion() {
    if (suggestion) setPrompt(suggestion.enhanced);
    setSuggestion(null);
    setEnhanceState("idle");
    setEnhanceNotice(null);
  }

  function handleKeepOriginal() {
    setSuggestion(null);
    setEnhanceState("idle");
    setEnhanceNotice(null);
  }

  function handlePromptChange(event: React.ChangeEvent<HTMLInputElement>) {
    setPrompt(event.target.value);
    // A suggestion for stale text is misleading; drop it as soon as the user types.
    setSuggestion(null);
    setEnhanceState("idle");
    setEnhanceNotice(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    setIsPending(true);
    setError(null);

    try {
      const response = await fetch("/api/generate/character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          size,
          palette,
          projectId: projectId || undefined,
        }),
      });

      const payload = (await response.json()) as
        GenerateResponse | { error?: string };

      if (!response.ok) {
        if (response.status === 502) {
          // The server charges nothing when the provider fails; the prompt stays
          // in the field so the user can simply press Generate again.
          throw new Error("Generation failed, credits not charged, try again");
        }
        throw new Error(
          ("error" in payload && payload.error) ||
            `Generation failed (${response.status}).`,
        );
      }

      const data = payload as GenerateResponse;
      setResult(data);
      setCreditsLeft(data.creditsLeft);
      // Refresh server-rendered credit counts (overview page, etc.).
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Something went wrong.",
      );
    } finally {
      setIsPending(false);
    }
  }

  const isEnhancing = enhanceState === "loading";

  // Export buttons work on a fresh generation, or on the newest stored asset
  // when the panel is empty (so a result survives a page reload).
  const exportTarget =
    result !== null
      ? {
          assetId: result.assetId,
          provider: result.provider,
          size: result.size,
          palette: result.palette,
        }
      : latestAsset
        ? {
            assetId: latestAsset.assetId,
            provider: latestAsset.provider,
            size: latestAsset.size,
            palette: latestAsset.palette,
          }
        : null;

  function handleDownload(format: "png" | "spritesheet" | "json") {
    if (!exportTarget) return;
    window.location.assign(
      `/api/export/${encodeURIComponent(exportTarget.assetId)}?format=${format}`,
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="prompt">Prompt</Label>
        <Input
          id="prompt"
          value={prompt}
          onChange={handlePromptChange}
          placeholder="white hair boy with lightning power"
          maxLength={1000}
          required
          autoComplete="off"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleEnhance}
            disabled={
              isEnhancing || enhanceUnavailable || isPending || !prompt.trim()
            }
          >
            <WandSparklesIcon />
            {isEnhancing ? "Enhancing…" : "Enhance with AI"}
          </Button>
          <span className="text-xs text-muted-foreground">
            Optional · free · no credits
          </span>
        </div>
      </div>

      {suggestion ? (
        <Card className="gap-3 py-4">
          <CardContent className="space-y-3 px-4 text-sm">
            <p className="font-pixel text-[10px] text-primary">
              AI Suggestion:
            </p>
            <p className="leading-relaxed">{suggestion.enhanced}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" onClick={handleUseSuggestion}>
                Use this prompt
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleKeepOriginal}
              >
                Keep original
              </Button>
              <span className="text-xs text-muted-foreground">
                {suggestion.model}
              </span>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {enhanceNotice ? (
        <p className="text-xs text-muted-foreground">{enhanceNotice}</p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="size">Size</Label>
          <select
            id="size"
            value={size}
            onChange={(event) =>
              setSize(Number(event.target.value) as CharacterSize)
            }
            className={selectClasses}
          >
            {CHARACTER_SIZES.map((option) => (
              <option key={option} value={option}>
                {option}×{option}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="palette">Palette</Label>
          <select
            id="palette"
            value={palette}
            onChange={(event) =>
              setPalette(event.target.value as CharacterPalette)
            }
            className={selectClasses}
          >
            {CHARACTER_PALETTES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>

      {projects.length > 0 ? (
        <div className="space-y-2">
          <Label htmlFor="project">Project</Label>
          <select
            id="project"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            className={selectClasses}
          >
            {/* Empty value lets the API fall back to the latest project. */}
            <option value="">Latest project (default)</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="submit" disabled={isPending || !prompt.trim()}>
          <SparklesIcon />
          {isPending ? "Generating…" : "Generate character"}
        </Button>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CoinsIcon className="size-3.5" />
          {creditsLeft} credits left
        </span>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="flex items-center gap-4 border border-dashed border-border p-4">
          <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden border border-border bg-background">
            {result.provider === "pixellab" ? (
              // eslint-disable-next-line @next/next/no-img-element -- generated sprites are data URLs, so next/image has nothing to optimize
              <img
                src={result.imageUrl}
                alt={`Generated pixel-art sprite in the ${result.palette} palette`}
                className="size-full [image-rendering:pixelated]"
              />
            ) : (
              <PlaceholderSprite size={64} className="text-primary" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-pixel text-[10px] text-primary">
                SPRITE READY
              </p>
              <span className="border border-border px-1.5 py-0.5 font-pixel text-[9px] text-muted-foreground">
                {result.provider === "pixellab" ? "PixelLab" : "Mock"}
              </span>
            </div>
            <p className="break-all text-muted-foreground">
              <code>
                {result.provider === "pixellab"
                  ? "data:image/png"
                  : result.imageUrl}
              </code>{" "}
              · {result.size}×{result.size} · {result.palette}
            </p>
            <p className="text-muted-foreground">
              {result.projectName} · asset {result.assetId.slice(0, 10)}…
            </p>
            {result.providerUsage ? (
              <p className="text-muted-foreground">
                PixelLab{" "}
                {result.providerUsage.type === "usd"
                  ? `$${result.providerUsage.usd ?? 0}`
                  : `${result.providerUsage.generations ?? 0} generation(s)`}
              </p>
            ) : null}
            <p className="text-foreground">{creditsLeft} credits left</p>
          </div>
        </div>
      ) : null}

      {!isPending && exportTarget ? (
        <div className="space-y-2 border-t border-dashed border-border pt-4">
          <p className="font-pixel text-[10px] text-primary">EXPORT</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleDownload("png")}
            >
              <DownloadIcon />
              Download PNG
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleDownload("spritesheet")}
            >
              <DownloadIcon />
              Download Sprite Sheet
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleDownload("json")}
            >
              <DownloadIcon />
              Download JSON
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {result
              ? `${result.size}×${result.size} · ${result.palette} · free, no credits`
              : `Latest saved sprite · ${exportTarget.size}×${exportTarget.size} · ${exportTarget.palette} · free, no credits`}
          </p>
        </div>
      ) : null}
    </form>
  );
}
