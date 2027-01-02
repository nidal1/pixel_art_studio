import Link from "next/link";
import { FilmIcon } from "lucide-react";

import { AnimateEditor } from "@/components/dashboard/animate-editor";
import { PageHeader } from "@/components/dashboard/page-header";
import { PlaceholderPanel } from "@/components/dashboard/placeholder-panel";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getDevUserSummary, getLatestAnimatableAsset } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AnimatePage() {
  const [asset, user] = await Promise.all([
    getLatestAnimatableAsset(),
    getDevUserSummary(),
  ]);

  if (!asset || !user) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <PageHeader
          title="ANIMATE"
          description="Turn a stored sprite into a short 4-frame animation with a playable preview and JSON export. Mock provider in Slice 0."
        />
        <PlaceholderPanel message="Generate a character first" />
        <div className="flex justify-center">
          <Button asChild>
            <Link href="/dashboard/canvas">Go to Canvas</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="ANIMATE"
        description="Choose an action, generate a 4-frame animation and preview it with play/pause and a frame strip. Slice 0 is mock only: no PixelLab call yet."
        actions={
          <span className="text-xs text-muted-foreground">
            {asset.characterName} · {asset.size}×{asset.size} · {asset.palette}
          </span>
        }
      />

      <Card className="pixel-shadow">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-pixel text-xs">
            <FilmIcon className="size-3.5 text-primary" />
            ANIMATION STUDIO
          </CardTitle>
          <CardDescription>
            Pick Idle, Walk, Run or Attack and generate a 4-frame mock
            animation. Each run costs 2 credits and writes a Generation +
            Animation row only on success. The provider is Mock in this slice;
            real PixelLab animation comes in Slice 1.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AnimateEditor asset={asset} initialCredits={user.credits} />
        </CardContent>
      </Card>
    </div>
  );
}
