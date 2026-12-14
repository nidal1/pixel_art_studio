/**
 * A tiny pixel-art sprite: a 2D grid rendered as a CSS grid of square cells.
 * `#` is a lit pixel, `.` is empty. Drop it anywhere and colour it with
 * Tailwind text utilities (e.g. `className="text-primary"`).
 */
const SPRITE = [
  "....####....",
  "..##....##..",
  ".#........#.",
  ".#.##..##.#.",
  ".#........#.",
  "..##....##..",
  "...######...",
  "..###..###..",
  ".#........#.",
  ".#..#..#..#.",
  "..#......#..",
  "...#....#...",
] as const;

export function PixelSprite({
  className,
  size = 10,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <div
      data-slot="pixel-sprite"
      aria-hidden
      className={`grid ${className ?? ""}`}
      style={{
        gridTemplateColumns: `repeat(${SPRITE[0].length}, ${size}px)`,
        gridAutoRows: `${size}px`,
      }}
    >
      {SPRITE.flatMap((row, y) =>
        row
          .split("")
          .map((cell, x) => (
            <span
              key={`${x}-${y}`}
              className={cell === "#" ? "bg-current" : undefined}
            />
          )),
      )}
    </div>
  );
}
