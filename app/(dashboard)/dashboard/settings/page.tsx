import { ThemeToggle } from "@/components/theme-toggle";
import { PageHeader } from "@/components/dashboard/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="SETTINGS"
        description="Tune the studio to your tastes."
      />

      <Card className="pixel-shadow">
        <CardHeader>
          <CardTitle className="font-pixel text-xs">APPEARANCE</CardTitle>
          <CardDescription>
            Pixel Art Studio is dark-first; switch it up if you like.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeToggle />
        </CardContent>
      </Card>
    </div>
  );
}
