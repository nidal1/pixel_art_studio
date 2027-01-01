"use client";

import * as React from "react";
import { DownloadIcon, RotateCcwIcon } from "lucide-react";
import { strToU8, zipSync } from "fflate";

import { Button } from "@/components/ui/button";
import {
  JOINT_NAMES,
  PART_COLORS,
  PART_LABELS,
  PART_RGB,
  RIG_BONES,
  SPLIT_PARTS,
  buildRigJson,
  clampPercent,
  computePartMask,
  countPartPixels,
  createDefaultJoints,
  cutPart,
  type CutPartResult,
  type JointName,
  type Joints,
  type SplitPart,
} from "@/lib/split-mask";
import { cn } from "@/lib/utils";

/**
 * Split & Rigging Step 1 - manual, free, no AI.
 *
 * Everything happens in the browser with Canvas: load the stored sprite into a
 * `size x size` canvas, let the user drag 13 Mixamo-style joints over it, run
 * the pure mask engine (`lib/split-mask.ts`) on every change, then export the
 * 6 part PNGs + rig.json as a ZIP with fflate.
 *
 * No server round-trip, no credits, no DB writes: joint positions live in
 * React state only for now. TODO (later): persist the rig in the database.
 */

type PartPreview = {
  part: SplitPart;
  dataUrl: string;
  count: number;
};

/** Checkerboard so transparent pixels are visible without touching globals.css. */
const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundColor: "var(--muted)",
  backgroundImage:
    "linear-gradient(45deg, var(--border) 25%, transparent 25%, transparent 75%, var(--border) 75%), linear-gradient(45deg, var(--border) 25%, transparent 25%, transparent 75%, var(--border) 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 8px 8px",
};

function putCutPartOnCanvas(image: CutPartResult): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
    0,
    0,
  );
  return canvas;
}

function cutPartToDataUrl(image: CutPartResult): string {
  return putCutPartOnCanvas(image).toDataURL("image/png");
}

function cutPartToPngBytes(image: CutPartResult): Promise<Uint8Array> {
  const canvas = putCutPartOnCanvas(image);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("PNG encoding failed"));
        return;
      }
      blob.arrayBuffer().then(
        (buffer) => resolve(new Uint8Array(buffer)),
        (error: unknown) => reject(error),
      );
    }, "image/png");
  });
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "character"
  );
}

export function SplitEditor({
  assetId,
  imageUrl,
  size,
  palette,
  characterName,
}: {
  assetId: string;
  imageUrl: string;
  size: number;
  palette: string;
  characterName: string;
}) {
  const [joints, setJoints] = React.useState<Joints>(() =>
    createDefaultJoints(),
  );
  const [selectedJoint, setSelectedJoint] = React.useState<JointName | null>(
    null,
  );
  const [hoveredJoint, setHoveredJoint] = React.useState<JointName | null>(
    null,
  );
  const [showBones, setShowBones] = React.useState(true);
  const [showMask, setShowMask] = React.useState(false);
  const [showOriginal, setShowOriginal] = React.useState(true);

  const [imageData, setImageData] = React.useState<ImageData | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState<string | null>(null);
  const [exportNotice, setExportNotice] = React.useState<string | null>(null);

  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  // Decode the stored sprite once into a size x size RGBA canvas.
  React.useEffect(() => {
    let cancelled = false;
    setImageData(null);
    setLoadError(null);

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setLoadError("Canvas 2D context is unavailable.");
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      try {
        setImageData(ctx.getImageData(0, 0, size, size));
        setLoadError(null);
      } catch {
        setLoadError("Could not read the sprite pixels.");
      }
    };
    img.onerror = () => {
      if (!cancelled) setLoadError("Could not load the sprite image.");
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, size]);

  const mask = React.useMemo(
    () => (imageData ? computePartMask(imageData, joints) : null),
    [imageData, joints],
  );

  const partCounts = React.useMemo(
    () => (mask ? countPartPixels(mask) : null),
    [mask],
  );

  // 6 full-canvas transparent PNG previews (data URLs) + pixel counts.
  const partPreviews = React.useMemo<PartPreview[] | null>(() => {
    if (!imageData || !mask || !partCounts) return null;
    return SPLIT_PARTS.map((part) => ({
      part,
      dataUrl: cutPartToDataUrl(cutPart(imageData, mask, part)),
      count: partCounts[part],
    }));
  }, [imageData, mask, partCounts]);

  // Compose the preview canvas: original + translucent part mask, pixelated.
  React.useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const width = size;
    const height = size;
    const out = new Uint8ClampedArray(width * height * 4);
    if (!imageData) {
      ctx.clearRect(0, 0, width, height);
      return;
    }

    const src = imageData.data;
    const tint = 0.6;
    for (let i = 0; i < width * height; i++) {
      const offset = i * 4;
      const alpha = src[offset + 3];
      if (alpha === 0) continue;

      const code = mask ? mask[i] : 0;
      const rgb = showMask && code > 0 ? PART_RGB[SPLIT_PARTS[code - 1]] : null;

      if (showOriginal) {
        if (rgb) {
          out[offset] = src[offset] * (1 - tint) + rgb[0] * tint;
          out[offset + 1] = src[offset + 1] * (1 - tint) + rgb[1] * tint;
          out[offset + 2] = src[offset + 2] * (1 - tint) + rgb[2] * tint;
        } else {
          out[offset] = src[offset];
          out[offset + 1] = src[offset + 1];
          out[offset + 2] = src[offset + 2];
        }
        out[offset + 3] = alpha;
      } else if (rgb) {
        out[offset] = rgb[0];
        out[offset + 1] = rgb[1];
        out[offset + 2] = rgb[2];
        out[offset + 3] = Math.round(alpha * 0.8);
      }
    }

    ctx.clearRect(0, 0, width, height);
    ctx.putImageData(new ImageData(out, width, height), 0, 0);
  }, [imageData, mask, showOriginal, showMask, size]);

  const updateJointFromPointer = React.useCallback(
    (name: JointName, clientX: number, clientY: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = clampPercent(((clientX - rect.left) / rect.width) * 100);
      const y = clampPercent(((clientY - rect.top) / rect.height) * 100);
      setJoints((previous) => ({
        ...previous,
        [name]: {
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
        },
      }));
    },
    [],
  );

  function handlePointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
    name: JointName,
  ) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedJoint(name);

    const handleMove = (moveEvent: PointerEvent) => {
      updateJointFromPointer(name, moveEvent.clientX, moveEvent.clientY);
    };
    const handleEnd = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("pointercancel", handleEnd);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);
  }

  function handleResetJoints() {
    setJoints(createDefaultJoints());
    setSelectedJoint(null);
    setHoveredJoint(null);
  }

  async function handleDownloadZip() {
    if (!imageData || !mask || exporting) return;
    setExporting(true);
    setExportError(null);
    setExportNotice(null);

    try {
      const files: Record<string, Uint8Array> = {};
      for (const part of SPLIT_PARTS) {
        files[`${part}.png`] = await cutPartToPngBytes(
          cutPart(imageData, mask, part),
        );
      }

      const rig = buildRigJson({
        joints,
        size,
        palette,
        characterName,
        assetId,
        createdAt: new Date().toISOString(),
      });
      files["rig.json"] = strToU8(JSON.stringify(rig, null, 2));

      const zipBytes = zipSync(files);
      const blob = new Blob([zipBytes], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const filename = `${slugify(characterName)}-${size}x${size}-parts.zip`;
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      setExportNotice(
        `Downloaded ${filename} · 6 PNGs at ${size}×${size} + rig.json · free, no credits`,
      );
    } catch {
      setExportError("Could not build the parts ZIP. Try again.");
    } finally {
      setExporting(false);
    }
  }

  const canExport = Boolean(imageData && mask && partPreviews);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={showBones ? "default" : "outline"}
              aria-pressed={showBones}
              onClick={() => setShowBones((value) => !value)}
            >
              Show bones
            </Button>
            <Button
              type="button"
              size="sm"
              variant={showMask ? "default" : "outline"}
              aria-pressed={showMask}
              onClick={() => setShowMask((value) => !value)}
            >
              Show mask
            </Button>
            <Button
              type="button"
              size="sm"
              variant={showOriginal ? "default" : "outline"}
              aria-pressed={showOriginal}
              onClick={() => setShowOriginal((value) => !value)}
            >
              Show original
            </Button>
            <span className="ml-auto text-xs text-muted-foreground">
              {characterName} · {size}×{size} · {palette}
            </span>
          </div>

          <div
            ref={stageRef}
            data-split-stage
            className="relative aspect-square w-full touch-none overflow-hidden border border-border select-none"
            style={CHECKERBOARD_STYLE}
          >
            <canvas
              ref={displayCanvasRef}
              width={size}
              height={size}
              data-split-canvas
              aria-label={`${characterName} sprite preview with draggable joints`}
              className="pointer-events-none absolute inset-0 size-full [image-rendering:pixelated]"
            />

            {showBones ? (
              <svg
                viewBox={`0 0 ${size} ${size}`}
                className="pointer-events-none absolute inset-0 size-full"
                aria-hidden="true"
              >
                {RIG_BONES.map((bone) => {
                  const from = joints[bone.from];
                  const to = joints[bone.to];
                  return (
                    <line
                      key={`${bone.from}-${bone.to}`}
                      x1={(from.x / 100) * size}
                      y1={(from.y / 100) * size}
                      x2={(to.x / 100) * size}
                      y2={(to.y / 100) * size}
                      stroke={PART_COLORS[bone.part]}
                      strokeWidth={1.5}
                      strokeOpacity={0.9}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}
              </svg>
            ) : null}

            {JOINT_NAMES.map((name) => {
              const point = joints[name];
              const isSelected = selectedJoint === name;
              const isHovered = hoveredJoint === name;
              const labelToLeft = point.x > 78;
              const labelBelow = point.y < 10;

              return (
                <button
                  key={name}
                  type="button"
                  data-joint={name}
                  aria-label={`Joint ${name}`}
                  aria-pressed={isSelected}
                  onPointerDown={(event) => handlePointerDown(event, name)}
                  onPointerEnter={() => setHoveredJoint(name)}
                  onPointerLeave={() =>
                    setHoveredJoint((current) =>
                      current === name ? null : current,
                    )
                  }
                  onFocus={() => setHoveredJoint(name)}
                  onBlur={() =>
                    setHoveredJoint((current) =>
                      current === name ? null : current,
                    )
                  }
                  className={cn(
                    "absolute z-10 size-4 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-2 border-background shadow-sm transition-colors active:cursor-grabbing",
                    isSelected
                      ? "z-20 bg-primary ring-2 ring-primary/60"
                      : "bg-secondary hover:bg-primary/80",
                  )}
                  style={{ left: `${point.x}%`, top: `${point.y}%` }}
                >
                  {isSelected || isHovered ? (
                    <span
                      className={cn(
                        "pointer-events-none absolute top-1/2 -translate-y-1/2 border border-border bg-background px-1.5 py-0.5 font-pixel text-[8px] whitespace-nowrap text-foreground",
                        labelToLeft ? "right-full mr-1" : "left-full ml-1",
                        labelBelow && "top-0 translate-y-0",
                      )}
                    >
                      {name}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {loadError ? (
            <p role="alert" className="text-xs text-destructive">
              {loadError}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Drag the joints to match the sprite. Labels appear on hover or
              when selected. Joints are clamped to 0-100% of the canvas.
            </p>
          )}
        </div>

        <aside className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-pixel text-[10px] text-primary">JOINTS</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetJoints}
              >
                <RotateCcwIcon />
                Reset
              </Button>
            </div>
            <div className="grid gap-1">
              {JOINT_NAMES.map((name) => {
                const point = joints[name];
                const isSelected = selectedJoint === name;
                return (
                  <button
                    key={name}
                    type="button"
                    data-joint-row={name}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedJoint(name)}
                    onPointerEnter={() => setHoveredJoint(name)}
                    onPointerLeave={() =>
                      setHoveredJoint((current) =>
                        current === name ? null : current,
                      )
                    }
                    className={cn(
                      "flex items-center justify-between gap-2 border px-2 py-1.5 text-left text-[10px] transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border text-muted-foreground hover:border-primary/60 hover:text-foreground",
                    )}
                  >
                    <span className="font-pixel text-[8px]">{name}</span>
                    <span className="tabular-nums">
                      {point.x.toFixed(1)}%, {point.y.toFixed(1)}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 border-t border-dashed border-border pt-3">
            <p className="font-pixel text-[10px] text-primary">MASK LEGEND</p>
            <ul className="grid gap-1 text-[10px]">
              {SPLIT_PARTS.map((part) => (
                <li key={part} className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="inline-block size-2.5 border border-background"
                      style={{ backgroundColor: PART_COLORS[part] }}
                    />
                    {PART_LABELS[part]}
                  </span>
                  <span
                    className="text-muted-foreground tabular-nums"
                    data-part-count={part}
                  >
                    {partCounts ? partCounts[part] : 0} px
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <section className="space-y-3 border-t border-dashed border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-pixel text-[10px] text-primary">PARTS PREVIEW</p>
          <p className="text-xs text-muted-foreground">
            6 full-canvas transparent PNGs · {size}×{size}
          </p>
        </div>
        {partPreviews ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {partPreviews.map(({ part, dataUrl, count }) => (
              <div key={part} className="space-y-1.5">
                <div
                  className="relative aspect-square w-full overflow-hidden border border-border"
                  style={CHECKERBOARD_STYLE}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- inline PNG data URL preview */}
                  <img
                    src={dataUrl}
                    alt={`${PART_LABELS[part]} part preview`}
                    data-part-preview={part}
                    className="size-full [image-rendering:pixelated]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="flex items-center gap-1.5 font-pixel text-[8px]">
                    <span
                      className="inline-block size-2"
                      style={{ backgroundColor: PART_COLORS[part] }}
                    />
                    {PART_LABELS[part]}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {count} px
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {loadError ?? "Loading sprite pixels…"}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Holes along the split edges are expected in Step 1 - clean them up in
          Aseprite or Godot. AI part completion comes later.
        </p>
      </section>

      <section className="space-y-3 border-t border-dashed border-border pt-4">
        <p className="font-pixel text-[10px] text-primary">EXPORT</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={handleDownloadZip}
            disabled={!canExport || exporting}
          >
            <DownloadIcon />
            {exporting ? "Building ZIP…" : "Download Parts ZIP"}
          </Button>
          <span className="text-xs text-muted-foreground">
            6 part PNGs + rig.json · free · no credits · no AI
          </span>
        </div>
        {exportError ? (
          <p role="alert" className="text-xs text-destructive">
            {exportError}
          </p>
        ) : null}
        {exportNotice ? (
          <p className="text-xs text-muted-foreground">{exportNotice}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Joints live only in your browser for now (nothing is saved to the
          database). TODO later: persist the rig in the DB.
        </p>
      </section>
    </div>
  );
}
