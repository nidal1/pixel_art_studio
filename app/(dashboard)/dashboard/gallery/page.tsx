import { PageHeader } from "@/components/dashboard/page-header";
import { PlaceholderPanel } from "@/components/dashboard/placeholder-panel";

export default function GalleryPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="GALLERY"
        description="Everything you've published, in one sprite sheet."
      />
      <PlaceholderPanel message="Nothing in the gallery yet. Published works will be collected here." />
    </div>
  );
}
