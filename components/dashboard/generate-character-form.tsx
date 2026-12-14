"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CoinsIcon, SparklesIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CHARACTER_PALETTES,
  CHARACTER_SIZES,
  type CharacterPalette,
  type CharacterSize,
} from "@/lib/generation";
import { PlaceholderSprite } from "@/lib/placeholder-sprite";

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
};

const selectClasses =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30";

export function GenerateCharacterForm({
  projects,
  initialCredits,
}: {
  projects: ProjectOption[];
  initialCredits: number;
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

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="prompt">Prompt</Label>
        <Input
          id="prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder="white hair boy with lightning power"
          maxLength={1000}
          required
          autoComplete="off"
        />
      </div>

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
          <div className="flex size-24 items-center justify-center border border-border bg-background">
            <PlaceholderSprite size={64} className="text-primary" />
          </div>
          <div className="min-w-0 flex-1 space-y-1 text-xs">
            <p className="font-pixel text-[10px] text-primary">SPRITE READY</p>
            <p className="break-all text-muted-foreground">
              <code>{result.imageUrl}</code> · {result.size}×{result.size} ·{" "}
              {result.palette}
            </p>
            <p className="text-muted-foreground">
              {result.projectName} · asset {result.assetId.slice(0, 10)}…
            </p>
            <p className="text-foreground">{creditsLeft} credits left</p>
          </div>
        </div>
      ) : null}
    </form>
  );
}
