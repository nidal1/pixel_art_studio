"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CoinsIcon,
  DownloadIcon,
  PauseIcon,
  PlayIcon,
  SparklesIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ANIMATION_ACTIONS,
  ANIMATION_ACTION_LABELS,
  ANIMATION_DIRECTION_LABEL,
  ANIMATION_FPS_OPTIONS,
  ANIMATION_FRAME_COUNT,
  DEFAULT_ANIMATION_FPS,
  type AnimationAction,
  type AnimationFps,
  type MockAnimationFrame,
} from "@/lib/animation-options";
import { CREDITS } from "@/lib/credits";
import { PlaceholderSprite } from "@/lib/placeholder-sprite";
import type { SplitSourceAsset } from "@/lib/queries";
import { cn } from "@/lib/utils";

type AnimationResponse = {
  animationId: string;
  generationId: string;
  sourceAssetId: string;
  characterId: string;
  action: AnimationAction;
  frameCount: number;
  fps: number;
  direction: string;
  size: number;
  palette: string;
  provider: "mock";
  model: "mock";
  frames: MockAnimationFrame[];
  creditsLeft: number;
};

/** Mock frame bob offsets (px) so playback visibly moves the placeholder. */
const MOCK_FRAME_OFFSETS = [0, -6, 0, 6] as const;

/** Checkerboard so transparent pixels are visible without touching globals.css. */
const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundColor: "var(--muted)",
  backgroundImage:
    "linear-gradient(45deg, var(--border) 25%, transparent 25%, transparent 75%, var(--border) 75%), linear-gradient(45deg, var(--border) 25%, transparent 25%, transparent 75%, var(--border) 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 8px 8px",
};

const selectClasses =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30";

export function AnimateEditor({
  asset,
  initialCredits,
}: {
  asset: SplitSourceAsset;
  initialCredits: number;
}) {
  const router = useRouter();
  const [action, setAction] = React.useState<AnimationAction>("idle");
  const [fps, setFps] = React.useState<AnimationFps>(DEFAULT_ANIMATION_FPS);
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<AnimationResponse | null>(null);
  const [creditsLeft, setCreditsLeft] = React.useState(initialCredits);

  const [frameIndex, setFrameIndex] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);

  // Advance the current frame while the player is playing.
  React.useEffect(() => {
    if (!isPlaying || !result) return;
    const delay = Math.max(50, Math.round(1000 / result.fps));
    const timer = window.setInterval(() => {
      setFrameIndex((index) => (index + 1) % result.frames.length);
    }, delay);
    return () => window.clearInterval(timer);
  }, [isPlaying, result]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      const response = await fetch("/api/generate/animation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          fps,
          sourceAssetId: asset.assetId,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        AnimationResponse | { error?: string } | null;

      if (!response.ok) {
        throw new Error(
          (payload && "error" in payload && payload.error) ||
            `Animation failed (${response.status}).`,
        );
      }

      const data = payload as AnimationResponse;
      setResult(data);
      setCreditsLeft(data.creditsLeft);
      setFrameIndex(0);
      setIsPlaying(false);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Something went wrong.",
      );
    } finally {
      setIsPending(false);
    }
  }

  function handlePlayToggle() {
    if (!result) return;
    setIsPlaying((playing) => !playing);
  }

  function handleScrub(index: number) {
    setFrameIndex(index);
    setIsPlaying(false);
  }

  function handleDownloadJson() {
    if (!result) return;
    window.location.assign(
      `/api/export/animation/${encodeURIComponent(result.animationId)}?format=json`,
    );
  }

  const currentOffset = result
    ? (MOCK_FRAME_OFFSETS[frameIndex % MOCK_FRAME_OFFSETS.length] ?? 0)
    : 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div
          className="size-32 shrink-0 border border-border p-2"
          style={CHECKERBOARD_STYLE}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- stored sprites are data URLs, so next/image has nothing to optimize */}
          <img
            src={asset.imageUrl}
            alt={`Stored source sprite for ${asset.characterName}`}
            className="size-full [image-rendering:pixelated]"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1 text-xs">
          <p className="font-pixel text-[10px] text-primary">SOURCE SPRITE</p>
          <p className="break-all text-muted-foreground">
            {asset.size}×{asset.size} · {asset.palette} · {asset.characterName}
          </p>
          <p className="text-muted-foreground">
            asset {asset.assetId.slice(0, 10)}… · read-only, never modified
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Action</Label>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Animation action"
        >
          {ANIMATION_ACTIONS.map((option) => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={action === option ? "default" : "outline"}
              disabled={isPending}
              onClick={() => setAction(option)}
              aria-pressed={action === option}
              data-action-option={option}
            >
              {ANIMATION_ACTION_LABELS[option]}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="frames">Frames</Label>
          <select
            id="frames"
            value={ANIMATION_FRAME_COUNT}
            disabled
            className={selectClasses}
            data-frames
          >
            <option value={ANIMATION_FRAME_COUNT}>
              {ANIMATION_FRAME_COUNT} frames
            </option>
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="fps">FPS</Label>
          <select
            id="fps"
            value={fps}
            disabled={isPending}
            onChange={(event) =>
              setFps(Number(event.target.value) as AnimationFps)
            }
            className={selectClasses}
            data-fps
          >
            {ANIMATION_FPS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option} FPS
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="direction">Direction</Label>
          <Input
            id="direction"
            value={ANIMATION_DIRECTION_LABEL}
            readOnly
            aria-readonly="true"
            data-direction
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={isPending}>
            <SparklesIcon />
            {isPending ? "Animating…" : "Generate animation"}
          </Button>
          <span className="text-xs text-muted-foreground" data-animation-cost>
            Costs {CREDITS.animationCost} credits · {ANIMATION_FRAME_COUNT}{" "}
            frames · {asset.size}×{asset.size}
          </span>
        </div>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CoinsIcon className="size-3.5" />
          <span data-credits-left>{creditsLeft}</span> credits left
        </span>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="space-y-4 border border-dashed border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-pixel text-[10px] text-primary">
                ANIMATION READY
              </p>
              <span
                className="border border-border px-1.5 py-0.5 font-pixel text-[9px] text-muted-foreground"
                data-provider-badge
              >
                {result.provider === "mock" ? "Mock" : "PixelLab"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {ANIMATION_ACTION_LABELS[result.action]} · {result.size}×
              {result.size} · {result.palette}
            </p>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row">
            <div
              className="flex size-40 shrink-0 items-center justify-center border border-border"
              style={CHECKERBOARD_STYLE}
              data-animation-player
              data-active-frame={frameIndex}
            >
              <div
                style={{ transform: `translateY(${currentOffset}px)` }}
                className="transition-none"
              >
                <PlaceholderSprite size={112} className="text-primary" />
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePlayToggle}
                  data-play-toggle
                >
                  {isPlaying ? <PauseIcon /> : <PlayIcon />}
                  {isPlaying ? "Pause" : "Play"}
                </Button>
                <span
                  className="text-xs text-muted-foreground"
                  data-player-label
                >
                  {result.frames.length} frames · {result.fps} FPS
                </span>
              </div>

              <div className="flex flex-wrap gap-2" data-frame-strip>
                {result.frames.map((frame, index) => {
                  const offset =
                    (MOCK_FRAME_OFFSETS[index % MOCK_FRAME_OFFSETS.length] ??
                      0) / 2;
                  return (
                    <button
                      key={frame.index}
                      type="button"
                      onClick={() => handleScrub(index)}
                      className={cn(
                        "flex size-14 items-center justify-center border transition-colors",
                        index === frameIndex
                          ? "border-primary ring-1 ring-primary"
                          : "border-border hover:border-primary/60",
                      )}
                      style={CHECKERBOARD_STYLE}
                      aria-label={`Show frame ${index + 1}`}
                      aria-pressed={index === frameIndex}
                      data-frame-thumb={index}
                    >
                      <div style={{ transform: `translateY(${offset}px)` }}>
                        <PlaceholderSprite size={32} className="text-primary" />
                      </div>
                    </button>
                  );
                })}
              </div>

              <p className="text-xs break-all text-muted-foreground">
                animation {result.animationId.slice(0, 10)}… · source asset{" "}
                {result.sourceAssetId.slice(0, 10)}…
              </p>
            </div>
          </div>

          <div className="space-y-2 border-t border-dashed border-border pt-4">
            <p className="font-pixel text-[10px] text-primary">EXPORT</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadJson}
                data-export-json
              >
                <DownloadIcon />
                Download JSON
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={result.provider === "mock"}
                data-export-spritesheet
              >
                <DownloadIcon />
                Download Sprite Sheet
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={result.provider === "mock"}
                data-export-gif
              >
                <DownloadIcon />
                Download GIF
              </Button>
            </div>
            <p className="text-xs text-muted-foreground" data-export-hint>
              {result.provider === "mock"
                ? "Mock animation: JSON export only. Sprite sheet and GIF require a real generated animation."
                : "Sprite sheet and GIF become available with real generated frames."}
            </p>
          </div>
        </div>
      ) : null}
    </form>
  );
}
