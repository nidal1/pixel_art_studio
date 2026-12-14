import Link from "next/link";

import { PixelSprite } from "@/components/pixel-sprite";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center">
      <PixelSprite className="text-accent" />
      <h1 className="font-pixel text-3xl">404</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        That pixel doesn&apos;t exist. Maybe it was scrolled off the canvas.
      </p>
      <Button asChild variant="outline">
        <Link href="/">Back to safety</Link>
      </Button>
    </main>
  );
}
