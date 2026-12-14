import Link from "next/link";

import { PixelSprite } from "@/components/pixel-sprite";
import { siteConfig } from "@/lib/config";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center p-6">
      <Link
        href="/"
        className="absolute top-6 left-6 flex items-center gap-3 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <PixelSprite size={2} className="text-primary" />
        <span className="font-pixel text-[10px]">{siteConfig.name}</span>
      </Link>

      <div className="w-full max-w-sm">{children}</div>

      {/* Decorative corner pixels. */}
      <div
        aria-hidden
        className="pixel-blink pointer-events-none absolute right-6 bottom-6 size-2 bg-accent"
      />
    </main>
  );
}
