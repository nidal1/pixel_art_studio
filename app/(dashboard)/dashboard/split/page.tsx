import Link from "next/link";
import { ScissorsIcon } from "lucide-react";

import { PageHeader } from "@/components/dashboard/page-header";
import { PlaceholderPanel } from "@/components/dashboard/placeholder-panel";
import { SplitEditor } from "@/components/dashboard/split-editor";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getLatestSplitAsset } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function SplitPage() {
  const asset = await getLatestSplitAsset();

  if (!asset) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <PageHeader
          title="SPLIT & RIGGING"
          description="Split a sprite into body parts with Mixamo-style joints and export the parts + rig.json. Free, manual, no AI."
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
        title="SPLIT & RIGGING"
        description="Place Mixamo-style joints on the sprite, preview bones and the colored mask, then export the 6 body parts + rig.json. Free manual split, no AI."
        actions={
          <span className="text-xs text-muted-foreground">
            {asset.characterName} · {asset.size}×{asset.size} · {asset.palette}
          </span>
        }
      />

      <Card className="pixel-shadow">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-pixel text-xs">
            <ScissorsIcon className="size-3.5 text-primary" />
            MANUAL SPLIT
          </CardTitle>
          <CardDescription>
            Drag the joints to match the anatomy, preview the mask and the 6
            parts, then download the parts ZIP. Holes at the edges are expected
            - fix them in Aseprite or Godot. Free, no credits, no AI; joints
            stay in your browser for now.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SplitEditor
            assetId={asset.assetId}
            imageUrl={asset.imageUrl}
            size={asset.size}
            palette={asset.palette}
            characterName={asset.characterName}
          />
        </CardContent>
      </Card>
    </div>
  );
}
