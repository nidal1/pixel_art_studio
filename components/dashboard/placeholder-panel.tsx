import { PixelSprite } from "@/components/pixel-sprite";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Empty-state block used by dashboard routes that aren't built yet.
 */
export function PlaceholderPanel({
  message,
  className,
}: {
  message: string;
  className?: string;
}) {
  return (
    <Card className={cn("border-dashed bg-card/60", className)}>
      <CardContent className="flex flex-col items-center justify-center gap-4 py-16 text-center">
        <PixelSprite className="pixel-blink text-muted-foreground" size={6} />
        <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      </CardContent>
    </Card>
  );
}
