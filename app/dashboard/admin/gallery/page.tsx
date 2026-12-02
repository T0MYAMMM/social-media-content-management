import { Suspense } from "react";
import { GalleryView } from "@/components/templates/personal-brand/slices/admin/gallery/GalleryView";

export default function Page() {
  return (
    <Suspense>
      <GalleryView />
    </Suspense>
  );
}
