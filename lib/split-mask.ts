/**
 * Split & Rigging Step 1 - pure, client-safe mask engine (no server imports,
 * no DOM APIs, no dependencies).
 *
 * The user places 13 Mixamo-style joints over a front-facing sprite. Joints are
 * stored as percentages (0-100) of the sprite canvas so the editor can render
 * them over a responsive preview; `jointsToPixels` converts them to integer
 * pixel coordinates for the mask and for `rig.json`.
 *
 * Mask algorithm:
 *   - Every opaque pixel (alpha > 10) is assigned to the part whose bone
 *     segment(s) are nearest (point-to-segment distance, squared Euclidean).
 *   - Transparent pixels (alpha <= 10) stay unassigned (mask value 0).
 *   - Parts are assigned in SPLIT_PARTS order; a pixel exactly equidistant from
 *     two parts goes to the earlier part.
 *   - `cutPart` keeps the original RGBA of the assigned pixels and makes every
 *     other pixel fully transparent, at the exact original canvas size.
 *
 * Known trade-off: this nearest-bone split is fast and predictable, but the
 * edges between parts can leave "holes" (pixels that sit closer to a different
 * bone). That is expected for Step 1 - the user fixes holes in Aseprite/Godot.
 * AI completion of the parts (inpainting) is Step 2 and is NOT built yet.
 */

export const SPLIT_PARTS = [
  "head",
  "torso",
  "arm_left",
  "arm_right",
  "leg_left",
  "leg_right",
] as const;

export type SplitPart = (typeof SPLIT_PARTS)[number];

export const JOINT_NAMES = [
  "neck",
  "shoulder_left",
  "shoulder_right",
  "elbow_left",
  "elbow_right",
  "wrist_left",
  "wrist_right",
  "hips",
  "knee_left",
  "knee_right",
  "ankle_left",
  "ankle_right",
  "head_top",
] as const;

export type JointName = (typeof JOINT_NAMES)[number];

/** Joint position as a percentage (0-100) of the sprite canvas. */
export type JointPoint = { x: number; y: number };
export type Joints = Record<JointName, JointPoint>;

/** Joint coordinates in integer pixels of the sprite canvas. */
export type PixelPoint = { x: number; y: number };
export type PixelJoints = Record<JointName, PixelPoint>;

/**
 * Default joints for a front-facing T-pose-ish character sprite, as % of the
 * canvas. "left" / "right" are the viewer's left / right (screen-left arm is
 * at smaller x), matching how Mixamo-style front rigs read on screen.
 */
export const DEFAULT_JOINTS: Joints = {
  neck: { x: 50, y: 28 },
  shoulder_left: { x: 35, y: 32 },
  shoulder_right: { x: 65, y: 32 },
  elbow_left: { x: 22, y: 45 },
  elbow_right: { x: 78, y: 45 },
  wrist_left: { x: 12, y: 58 },
  wrist_right: { x: 88, y: 58 },
  hips: { x: 50, y: 55 },
  knee_left: { x: 42, y: 75 },
  knee_right: { x: 58, y: 75 },
  ankle_left: { x: 42, y: 95 },
  ankle_right: { x: 58, y: 95 },
  head_top: { x: 50, y: 5 },
};

export const PART_LABELS: Record<SplitPart, string> = {
  head: "Head",
  torso: "Torso",
  arm_left: "Arm left",
  arm_right: "Arm right",
  leg_left: "Leg left",
  leg_right: "Leg right",
};

/** Distinct mask / legend colours (hex, also shown in the editor legend). */
export const PART_COLORS: Record<SplitPart, string> = {
  head: "#ffccaa",
  torso: "#29adff",
  arm_left: "#00e436",
  arm_right: "#ff004d",
  leg_left: "#ffec27",
  leg_right: "#ff77a8",
};

/** Same colours as RGB triplets, for per-pixel mask overlays. */
export const PART_RGB: Record<SplitPart, readonly [number, number, number]> = {
  head: [0xff, 0xcc, 0xaa],
  torso: [0x29, 0xad, 0xff],
  arm_left: [0x00, 0xe4, 0x36],
  arm_right: [0xff, 0x00, 0x4d],
  leg_left: [0xff, 0xec, 0x27],
  leg_right: [0xff, 0x77, 0xa8],
};

export type BoneSegment = { from: JointName; to: JointName };
export type RigBone = { from: JointName; to: JointName; part: SplitPart };

/**
 * Full skeleton: every bone drawn in the editor and listed in `rig.json`.
 * `neck -> shoulder_*` bones are visual/rig connectors; the mask only uses the
 * per-part limb segments in PART_MASK_SEGMENTS (the connector is short and
 * would otherwise steal neck pixels from the torso/head).
 */
export const RIG_BONES: readonly RigBone[] = [
  { from: "head_top", to: "neck", part: "head" },
  { from: "neck", to: "shoulder_left", part: "arm_left" },
  { from: "shoulder_left", to: "elbow_left", part: "arm_left" },
  { from: "elbow_left", to: "wrist_left", part: "arm_left" },
  { from: "neck", to: "shoulder_right", part: "arm_right" },
  { from: "shoulder_right", to: "elbow_right", part: "arm_right" },
  { from: "elbow_right", to: "wrist_right", part: "arm_right" },
  { from: "neck", to: "hips", part: "torso" },
  { from: "hips", to: "knee_left", part: "leg_left" },
  { from: "knee_left", to: "ankle_left", part: "leg_left" },
  { from: "hips", to: "knee_right", part: "leg_right" },
  { from: "knee_right", to: "ankle_right", part: "leg_right" },
];

/** Bone segments used to assign pixels to each part. */
export const PART_MASK_SEGMENTS: Record<SplitPart, readonly BoneSegment[]> = {
  head: [{ from: "head_top", to: "neck" }],
  torso: [{ from: "neck", to: "hips" }],
  arm_left: [
    { from: "shoulder_left", to: "elbow_left" },
    { from: "elbow_left", to: "wrist_left" },
  ],
  arm_right: [
    { from: "shoulder_right", to: "elbow_right" },
    { from: "elbow_right", to: "wrist_right" },
  ],
  leg_left: [
    { from: "hips", to: "knee_left" },
    { from: "knee_left", to: "ankle_left" },
  ],
  leg_right: [
    { from: "hips", to: "knee_right" },
    { from: "knee_right", to: "ankle_right" },
  ],
};

/** Mask values: 0 = unassigned (transparent pixel), 1..6 = SPLIT_PARTS index + 1. */
export const MASK_UNASSIGNED = 0;

/** Minimal RGBA image shape - matches DOM `ImageData` without referencing the DOM. */
export type RgbaImageData = {
  data: Uint8ClampedArray | number[];
  width: number;
  height: number;
};

export type CutPartResult = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

export type RigPart = {
  name: SplitPart;
  file: string;
  pivot: PixelPoint;
};

export type RigJson = {
  character: string;
  size: number;
  palette: string;
  assetId: string;
  joints: PixelJoints;
  bones: RigBone[];
  parts: RigPart[];
  createdAt: string;
};

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/** Fresh deep copy of DEFAULT_JOINTS (safe for React state / reset). */
export function createDefaultJoints(): Joints {
  const joints = {} as Joints;
  for (const name of JOINT_NAMES) {
    joints[name] = { ...DEFAULT_JOINTS[name] };
  }
  return joints;
}

/**
 * Convert percentage joints to integer pixel coordinates. 0% maps to pixel 0
 * and 100% maps to the last pixel (size - 1), clamped to the sprite bounds.
 */
export function jointsToPixels(
  joints: Joints,
  width: number,
  height: number,
): PixelJoints {
  const maxX = Math.max(0, width - 1);
  const maxY = Math.max(0, height - 1);
  const pixels = {} as PixelJoints;
  for (const name of JOINT_NAMES) {
    const point = joints[name];
    pixels[name] = {
      x: Math.round((clampPercent(point.x) / 100) * maxX),
      y: Math.round((clampPercent(point.y) / 100) * maxY),
    };
  }
  return pixels;
}

export function partCode(part: SplitPart): number {
  return SPLIT_PARTS.indexOf(part) + 1;
}

export function partFromCode(code: number): SplitPart | null {
  if (code < 1 || code > SPLIT_PARTS.length) return null;
  return SPLIT_PARTS[code - 1];
}

function distanceToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq),
  );
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  const ex = px - qx;
  const ey = py - qy;
  return ex * ex + ey * ey;
}

/**
 * Assign each opaque pixel (alpha > 10) to the part with the nearest bone
 * segment (point-to-segment distance). Transparent pixels stay 0.
 *
 * Returns a Uint8Array of width * height mask codes (see `partCode`).
 */
export function computePartMask(
  imageData: RgbaImageData,
  joints: Joints,
): Uint8Array {
  const { data, width, height } = imageData;
  const mask = new Uint8Array(width * height);
  const px = jointsToPixels(joints, width, height);

  // Pre-resolve every part's segments to pixel coordinates.
  const segments = SPLIT_PARTS.map((part) =>
    PART_MASK_SEGMENTS[part].map(({ from, to }) => ({
      ax: px[from].x,
      ay: px[from].y,
      bx: px[to].x,
      by: px[to].y,
    })),
  );

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (data[index * 4 + 3] <= 10) continue; // transparent -> unassigned

      const cx = x + 0.5;
      const cy = y + 0.5;
      let bestPart = -1;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (let p = 0; p < segments.length; p++) {
        for (const seg of segments[p]) {
          const distance = distanceToSegmentSq(
            cx,
            cy,
            seg.ax,
            seg.ay,
            seg.bx,
            seg.by,
          );
          if (distance < bestDistance) {
            bestDistance = distance;
            bestPart = p;
          }
        }
      }

      if (bestPart >= 0) mask[index] = bestPart + 1;
    }
  }

  return mask;
}

/** Count assigned pixels per part. */
export function countPartPixels(mask: Uint8Array): Record<SplitPart, number> {
  const counts = {} as Record<SplitPart, number>;
  for (const part of SPLIT_PARTS) counts[part] = 0;
  for (let i = 0; i < mask.length; i++) {
    const part = partFromCode(mask[i]);
    if (part) counts[part]++;
  }
  return counts;
}

/**
 * Full-canvas cut-out: same width/height as the source, original RGBA for
 * pixels assigned to `part`, fully transparent everywhere else.
 */
export function cutPart(
  imageData: RgbaImageData,
  mask: Uint8Array,
  part: SplitPart,
): CutPartResult {
  const { data, width, height } = imageData;
  const code = partCode(part);
  const out = new Uint8ClampedArray(width * height * 4);

  for (let i = 0; i < width * height; i++) {
    if (mask[i] !== code) continue;
    const offset = i * 4;
    out[offset] = data[offset];
    out[offset + 1] = data[offset + 1];
    out[offset + 2] = data[offset + 2];
    out[offset + 3] = data[offset + 3];
  }

  return { data: out, width, height };
}

/**
 * Pivot choice per part (all in pixel coordinates):
 *   - head       -> neck            (neck is the head's attachment point)
 *   - torso      -> hips            (body root)
 *   - arm_left   -> shoulder_left   (shoulder socket)
 *   - arm_right  -> shoulder_right  (shoulder socket)
 *   - leg_left   -> hips offset to the knee side: { x: knee_left.x, y: hips.y }
 *   - leg_right  -> hips offset to the knee side: { x: knee_right.x, y: hips.y }
 *
 * The leg pivots sit at hip height, directly above each knee, so each leg
 * rotates around its own hip socket instead of the centre line.
 */
export function pivotForPart(part: SplitPart, px: PixelJoints): PixelPoint {
  switch (part) {
    case "head":
      return { ...px.neck };
    case "torso":
      return { ...px.hips };
    case "arm_left":
      return { ...px.shoulder_left };
    case "arm_right":
      return { ...px.shoulder_right };
    case "leg_left":
      return { x: px.knee_left.x, y: px.hips.y };
    case "leg_right":
      return { x: px.knee_right.x, y: px.hips.y };
  }
}

/**
 * Build the `rig.json` payload exported next to the 6 part PNGs.
 *
 * Step 1 only: nothing is persisted to the database - joints live in browser
 * state. TODO (later): persist a Rig row (or `Asset.jsonData`) per asset.
 */
export function buildRigJson(args: {
  joints: Joints;
  size: number;
  palette: string;
  characterName: string;
  assetId: string;
  createdAt?: string;
}): RigJson {
  const px = jointsToPixels(args.joints, args.size, args.size);
  return {
    character: args.characterName,
    size: args.size,
    palette: args.palette,
    assetId: args.assetId,
    joints: px,
    bones: RIG_BONES.map(({ from, to, part }) => ({ from, to, part })),
    parts: SPLIT_PARTS.map((name) => ({
      name,
      file: `${name}.png`,
      pivot: pivotForPart(name, px),
    })),
    createdAt: args.createdAt ?? new Date().toISOString(),
  };
}
