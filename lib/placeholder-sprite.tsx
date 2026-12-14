import { cn } from "@/lib/utils";

/**
 * Inline stand-in for generated artwork until a real image pipeline exists.
 * Mirrors the `/placeholder-sprite.svg` file the API returns.
 */
export function PlaceholderSprite({
  className,
  size = 128,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden
      style={{ shapeRendering: "crispEdges" }}
      className={cn("block", className)}
    >
      <path fill="currentColor" opacity={0.04} d="M0 0h16v16H0z" />
      <path
        fill="currentColor"
        opacity={0.1}
        d="M0 0h1v1H0zM15 0h1v1H15zM0 15h1v1H0zM15 15h1v1H15z"
      />
      <path
        fill="currentColor"
        d="M5 3h6v1H5zM4 4h8v1H4zM4 5h1v3H4zM11 5h1v3H11zM4 8h8v1H4zM2 9h2v1H2zM12 9h2v1H12zM6 10h4v3H6z"
      />
      <path
        fill="currentColor"
        opacity={0.35}
        d="M5 6h2v2H5zM9 6h2v2H9zM7 10h2v1H7z"
      />
    </svg>
  );
}
