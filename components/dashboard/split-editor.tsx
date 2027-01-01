"use client";

import * as React from "react";
import { DownloadIcon, RotateCcwIcon } from "lucide-react";
import { strToU8, zipSync } from "fflate";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  partCode,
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

/** Optional zoom levels (OFF -> always Fit). 100% = Fit size; 150-400% scrolls. */
const ZOOM_LEVELS = ["fit", 100, 150, 200, 300, 400] as const;
type ZoomLevel = (typeof ZOOM_LEVELS)[number];

/** Left/right joint pairs mirrored by `Mirror joints` and `Flip horizontal`. */
const MIRROR_PAIRS: ReadonlyArray<readonly [JointName, JointName]> = [
  ["shoulder_left", "shoulder_right"],
  ["elbow_left", "elbow_right"],
  ["wrist_left", "wrist_right"],
  ["knee_left", "knee_right"],
  ["ankle_left", "ankle_right"],
];

const MIRROR_PARTNERS: Partial<Record<JointName, JointName>> = {
  shoulder_left: "shoulder_right",
  shoulder_right: "shoulder_left",
  elbow_left: "elbow_right",
  elbow_right: "elbow_left",
  wrist_left: "wrist_right",
  wrist_right: "wrist_left",
  knee_left: "knee_right",
  knee_right: "knee_left",
  ankle_left: "ankle_right",
  ankle_right: "ankle_left",
};

/** Center joints: mirrored mode locks their x to 50%. */
const CENTER_JOINTS: readonly JointName[] = ["neck", "hips", "head_top"];

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Mirror an RGBA image left-to-right (used while `Flip horizontal` is active). */
function flipImageDataHorizontally(image: ImageData): ImageData {
  const { width, height, data } = image;
  const mirrored = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = (y * width + (width - 1 - x)) * 4;
      mirrored[dst] = data[src];
      mirrored[dst + 1] = data[src + 1];
      mirrored[dst + 2] = data[src + 2];
      mirrored[dst + 3] = data[src + 3];
    }
  }
  return new ImageData(mirrored, width, height);
}

/** Mirror the joint skeleton horizontally (swap left/right pairs, center x=50). */
function flipJointsHorizontally(previous: Joints): Joints {
  const next: Joints = { ...previous };
  for (const [left, right] of MIRROR_PAIRS) {
    const leftPoint = previous[left];
    const rightPoint = previous[right];
    next[left] = { x: roundOne(100 - rightPoint.x), y: rightPoint.y };
    next[right] = { x: roundOne(100 - leftPoint.x), y: leftPoint.y };
  }
  for (const name of CENTER_JOINTS) {
    next[name] = { ...previous[name], x: 50 };
  }
  return next;
}

/**
 * Mirror a part mask left-to-right and swap left/right limb codes, so the
 * flipped mask is the exact horizontal mirror of the original (limb pixel
 * counts swap exactly, head/torso stay).
 */
function flipMaskHorizontally(
  mask: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const armLeft = partCode("arm_left");
  const armRight = partCode("arm_right");
  const legLeft = partCode("leg_left");
  const legRight = partCode("leg_right");
  const swapCode = (code: number): number => {
    if (code === armLeft) return armRight;
    if (code === armRight) return armLeft;
    if (code === legLeft) return legRight;
    if (code === legRight) return legLeft;
    return code;
  };
  const mirrored = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sourceCode = mask[y * width + (width - 1 - x)] ?? 0;
      mirrored[y * width + x] = swapCode(sourceCode);
    }
  }
  return mirrored;
}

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
  const [zoomEnabled, setZoomEnabled] = React.useState(false);
  const [zoom, setZoom] = React.useState<ZoomLevel>("fit");
  const [mirrorEnabled, setMirrorEnabled] = React.useState(false);
  const [flipped, setFlipped] = React.useState(false);

  const [imageData, setImageData] = React.useState<ImageData | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState<string | null>(null);
  const [exportNotice, setExportNotice] = React.useState<string | null>(null);

  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  const zoomIndex = ZOOM_LEVELS.indexOf(zoom);
  const zoomPercent = zoom === "fit" ? 100 : zoom;
  const zoomActive = zoomEnabled && zoomPercent > 100;
  const zoomLabel = zoom === "fit" ? "Fit" : `${zoom}%`;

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

  // Ctrl/Cmd + wheel zooming only while `Enable zoom` is checked.
  React.useEffect(() => {
    if (!zoomEnabled) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      if (event.deltaY === 0) return;
      setZoom((current) => {
        const index = ZOOM_LEVELS.indexOf(current);
        const nextIndex =
          event.deltaY < 0
            ? Math.min(ZOOM_LEVELS.length - 1, index + 1)
            : Math.max(0, index - 1);
        return ZOOM_LEVELS[nextIndex];
      });
    };
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [zoomEnabled]);

  // Keep the zoomed sprite centered inside its scroll viewport.
  React.useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (zoomActive) {
      viewport.scrollLeft = Math.max(
        0,
        (viewport.scrollWidth - viewport.clientWidth) / 2,
      );
      viewport.scrollTop = Math.max(
        0,
        (viewport.scrollHeight - viewport.clientHeight) / 2,
      );
    } else {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }
  }, [zoomActive, zoom]);

  // Flip horizontal mirrors the sprite pixels too: the preview, part
  // thumbnails and ZIP cuts use this effective mirrored image, and the mask is
  // the exact mirrored original mask (see below). `lib/split-mask.ts` stays
  // unchanged; flipping back restores the original pixels.
  const effectiveImageData = React.useMemo(() => {
    if (!imageData) return null;
    return flipped ? flipImageDataHorizontally(imageData) : imageData;
  }, [imageData, flipped]);

  const mask = React.useMemo(() => {
    if (!imageData) return null;
    if (!flipped) return computePartMask(imageData, joints);
    // Compute the mask in the original frame, then mirror it and swap the
    // left/right limb codes. Doing it this way keeps the flipped mask an exact
    // horizontal mirror (the half-pixel bone grid is not mirror-symmetric, so
    // recomputing on the flipped pixels would shift a few boundary pixels).
    const baseJoints = flipJointsHorizontally(joints);
    const baseMask = computePartMask(imageData, baseJoints);
    return flipMaskHorizontally(baseMask, imageData.width, imageData.height);
  }, [imageData, joints, flipped]);

  const partCounts = React.useMemo(
    () => (mask ? countPartPixels(mask) : null),
    [mask],
  );

  // 6 full-canvas transparent PNG previews (data URLs) + pixel counts.
  const partPreviews = React.useMemo<PartPreview[] | null>(() => {
    if (!effectiveImageData || !mask || !partCounts) return null;
    return SPLIT_PARTS.map((part) => ({
      part,
      dataUrl: cutPartToDataUrl(cutPart(effectiveImageData, mask, part)),
      count: partCounts[part],
    }));
  }, [effectiveImageData, mask, partCounts]);

  // Compose the preview canvas: original (mirrored while flipped) + mask.
  React.useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const width = size;
    const height = size;
    const out = new Uint8ClampedArray(width * height * 4);
    if (!effectiveImageData) {
      ctx.clearRect(0, 0, width, height);
      return;
    }

    const src = effectiveImageData.data;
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
  }, [effectiveImageData, mask, showOriginal, showMask, size]);

  const updateJointFromPointer = React.useCallback(
    (name: JointName, clientX: number, clientY: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const rawX = clampPercent(((clientX - rect.left) / rect.width) * 100);
      const rawY = clampPercent(((clientY - rect.top) / rect.height) * 100);
      const nextX =
        mirrorEnabled && CENTER_JOINTS.includes(name) ? 50 : roundOne(rawX);
      const nextY = roundOne(rawY);
      setJoints((previous) => {
        const next: Joints = {
          ...previous,
          [name]: { x: nextX, y: nextY },
        };
        if (mirrorEnabled) {
          const partner = MIRROR_PARTNERS[name];
          if (partner) {
            next[partner] = { x: roundOne(100 - nextX), y: nextY };
          }
        }
        return next;
      });
    },
    [mirrorEnabled],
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
    setFlipped(false);
  }

  function handleToggleZoom(enabled: boolean) {
    setZoomEnabled(enabled);
    if (!enabled) setZoom("fit");
  }

  function stepZoom(direction: 1 | -1) {
    setZoom((current) => {
      const index = ZOOM_LEVELS.indexOf(current);
      const nextIndex = Math.min(
        ZOOM_LEVELS.length - 1,
        Math.max(0, index + direction),
      );
      return ZOOM_LEVELS[nextIndex];
    });
  }

  function handleToggleMirror(enabled: boolean) {
    setMirrorEnabled(enabled);
    if (!enabled) return;
    // Center joints are locked to x = 50% while mirroring is on.
    setJoints((previous) => {
      let changed = false;
      const next: Joints = { ...previous };
      for (const name of CENTER_JOINTS) {
        if (next[name].x !== 50) {
          next[name] = { ...next[name], x: 50 };
          changed = true;
        }
      }
      return changed ? next : previous;
    });
  }

  function handleFlipHorizontal() {
    if (!mirrorEnabled) return;
    setJoints((previous) => flipJointsHorizontally(previous));
    setFlipped((value) => !value);
  }

  async function handleDownloadZip() {
    if (!effectiveImageData || !mask || exporting) return;
    setExporting(true);
    setExportError(null);
    setExportNotice(null);

    try {
      const files: Record<string, Uint8Array> = {};
      for (const part of SPLIT_PARTS) {
        files[`${part}.png`] = await cutPartToPngBytes(
          cutPart(effectiveImageData, mask, part),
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

  const canExport = Boolean(effectiveImageData && mask && partPreviews);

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

          <div className="grid gap-3 border border-dashed border-border p-3 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <input
                  id="enable-zoom"
                  type="checkbox"
                  data-enable-zoom
                  checked={zoomEnabled}
                  onChange={(event) => handleToggleZoom(event.target.checked)}
                  className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary"
                />
                <div className="space-y-1">
                  <Label
                    htmlFor="enable-zoom"
                    className="cursor-pointer text-xs font-medium"
                  >
                    Enable zoom
                  </Label>
                  <p className="text-[10px] text-muted-foreground">
                    Optional. Adds - / + / Fit controls and Ctrl/Cmd + wheel
                    zooming over the preview.
                  </p>
                </div>
              </div>
              {zoomEnabled ? (
                <div
                  className="flex flex-wrap items-center gap-2 pl-6"
                  data-zoom-controls
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Zoom out"
                    data-zoom-out
                    onClick={() => stepZoom(-1)}
                    disabled={zoomIndex === 0}
                  >
                    -
                  </Button>
                  <span
                    className="min-w-12 text-center text-xs tabular-nums"
                    data-zoom-value
                  >
                    {zoomLabel}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Zoom in"
                    data-zoom-in
                    onClick={() => stepZoom(1)}
                    disabled={zoomIndex === ZOOM_LEVELS.length - 1}
                  >
                    +
                  </Button>
                  <Button
                    type="button"
                    variant={zoom === "fit" ? "default" : "outline"}
                    size="sm"
                    data-zoom-fit
                    onClick={() => setZoom("fit")}
                  >
                    Fit
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <input
                  id="mirror-joints"
                  type="checkbox"
                  data-mirror-joints
                  checked={mirrorEnabled}
                  onChange={(event) => handleToggleMirror(event.target.checked)}
                  className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary"
                />
                <div className="space-y-1">
                  <Label
                    htmlFor="mirror-joints"
                    className="cursor-pointer text-xs font-medium"
                  >
                    Mirror joints
                  </Label>
                  <p className="text-[10px] text-muted-foreground">
                    Optional. Dragging a left or right joint mirrors its partner
                    (x = 100 - x) and center joints lock to x = 50%.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-flip-horizontal
                  onClick={handleFlipHorizontal}
                  disabled={!mirrorEnabled}
                >
                  Flip horizontal
                </Button>
                {flipped ? (
                  <span
                    data-flipped-badge
                    className="border border-accent px-1.5 py-0.5 font-pixel text-[8px] text-accent"
                  >
                    Flipped
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div
            ref={viewportRef}
            data-split-viewport
            className={cn(
              "relative aspect-square w-full touch-none border border-border select-none",
              zoomActive ? "overflow-auto" : "overflow-hidden",
            )}
            style={CHECKERBOARD_STYLE}
          >
            <div
              ref={stageRef}
              data-split-stage
              className="relative aspect-square"
              style={{ width: `${zoomPercent}%` }}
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
