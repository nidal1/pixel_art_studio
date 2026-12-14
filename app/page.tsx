import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";

import { PixelSprite } from "@/components/pixel-sprite";
import { Button } from "@/components/ui/button";
import { publicNavigation, siteConfig } from "@/lib/config";

export default function LandingPage() {
  return (
    <main className="relative mx-auto flex min-h-svh w-full max-w-5xl flex-col px-6 py-8">
      <header className="flex items-center justify-between">
        <span className="font-pixel text-xs">{siteConfig.name}</span>
        <nav className="flex items-center gap-4 text-sm">
          {publicNavigation.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>

      <section className="flex flex-1 flex-col items-start justify-center gap-8 py-20">
        <PixelSprite className="text-primary" />

        <div className="space-y-4">
          <h1 className="font-pixel text-4xl sm:text-5xl">
            PIXEL ART
            <br />
            <span className="text-primary">STUDIO</span>
          </h1>
          <p className="max-w-md text-sm text-muted-foreground">
            {siteConfig.tagline} Early build — very much in progress.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button asChild size="lg" className="pixel-shadow-primary">
            <Link href="/dashboard">
              Open the studio
              <ArrowRightIcon />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
      </section>

      <footer className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
        <span>
          v{siteConfig.version} — {siteConfig.status}
        </span>
        <span className="font-pixel text-[10px]">{siteConfig.shortName}</span>
      </footer>
    </main>
  );
}
