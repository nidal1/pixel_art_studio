import Link from "next/link";
import {
  ArrowRightIcon,
  FrameIcon,
  PaletteIcon,
  SparklesIcon,
} from "lucide-react";

import { PageHeader } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDevUserSummary } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getDevUserSummary();

  if (!user) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <PageHeader
          title="OVERVIEW"
          description="A quick look at what's happening in your studio."
        />
        <Card className="border-dashed bg-card/60">
          <CardContent className="py-16 text-center text-sm text-muted-foreground">
            The database is empty. Run{" "}
            <code className="text-foreground">npx prisma db seed</code> to
            create the <code className="text-foreground">dev</code> user and a
            starter project.
          </CardContent>
        </Card>
      </div>
    );
  }

  const stats = [
    {
      label: "Characters",
      value: String(user.characterCount),
      hint: user.characterCount
        ? `${user.assetCount} asset${user.assetCount === 1 ? "" : "s"} stored`
        : "No characters yet",
      icon: FrameIcon,
    },
    {
      label: "Projects",
      value: String(user.projectCount),
      hint: user.latestProject?.name ?? "No projects yet",
      icon: PaletteIcon,
    },
    {
      label: "Credits",
      value: String(user.credits),
      hint: "1 credit per mock generation",
      icon: SparklesIcon,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="OVERVIEW"
        description="A quick look at what's happening in your studio."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/dashboard/canvas">
              Generate
              <ArrowRightIcon />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <Card key={stat.label} className="pixel-shadow">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-pixel text-[10px] text-muted-foreground">
                {stat.label.toUpperCase()}
              </CardTitle>
              <stat.icon className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="space-y-1">
              <div className="font-pixel text-2xl">{stat.value}</div>
              <p className="text-xs text-muted-foreground">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <ArrowRightIcon className="size-3" />
        Signed in as <code className="text-foreground">{user.email}</code> (mock
        session) — studio is under construction.
      </p>
    </div>
  );
}
