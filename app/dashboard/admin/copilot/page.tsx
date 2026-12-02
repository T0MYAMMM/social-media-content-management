import { Suspense } from "react";
import { CopilotView } from "@/components/templates/personal-brand/slices/admin/copilot/CopilotView";

export default function Page() {
  return (
    <Suspense>
      <CopilotView />
    </Suspense>
  );
}
