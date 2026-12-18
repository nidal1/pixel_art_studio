import { SparklesIcon } from "lucide-react";

import { GenerateCharacterForm } from "@/components/dashboard/generate-character-form";
import { PageHeader } from "@/components/dashboard/page-header";
import { PlaceholderPanel } from "@/components/dashboard/placeholder-panel";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CREDITS } from "@/lib/credits";
import { getDevUserSummary, getLatestExportableAsset } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function CanvasPage() {
  const [user, latestAsset] = await Promise.all([
    getDevUserSummary(),
    getLatestExportableAsset(),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="CANVAS"
        description="Draw and edit pixel art, one square at a time."
        actions={
          <span className="text-xs text-muted-foreground">
            {user ? `${user.credits} credits` : "Database not seeded"}
          </span>
        }
      />

      <Card className="pixel-shadow">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-pixel text-xs">
            <SparklesIcon className="size-3.5 text-primary" />
            GENERATE CHARACTER
          </CardTitle>
          <CardDescription>
            Describe a character, PixelLab generates a pixel sprite for it. Each
            run costs {CREDITS.generationCost} credit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {user ? (
            <GenerateCharacterForm
              projects={user.latestProject ? [user.latestProject] : []}
              initialCredits={user.credits}
              latestAsset={latestAsset}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              The database is empty. Run{" "}
              <code className="text-foreground">npx prisma db seed</code> to
              create the <code className="text-foreground">dev</code> user.
            </p>
          )}
        </CardContent>
      </Card>

      <PlaceholderPanel message="The pixel editor isn't wired up yet. Generated sprites and drawing tools will live here." />
    </div>
  );
}
