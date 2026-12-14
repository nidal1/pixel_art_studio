import { PageHeader } from "@/components/dashboard/page-header";
import { PlaceholderPanel } from "@/components/dashboard/placeholder-panel";

export default function PalettesPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="PALETTES"
        description="Save limited colour sets for that authentic 16-bit look."
      />
      <PlaceholderPanel message="No palettes yet. Colour sets and import tools are on the way." />
    </div>
  );
}
