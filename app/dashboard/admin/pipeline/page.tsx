import { Suspense } from "react";
import { PipelineView } from "@/components/templates/personal-brand/slices/admin/pipeline/PipelineView";

export default function Page() {
  return (
    <Suspense>
      <PipelineView />
    </Suspense>
  );
}
