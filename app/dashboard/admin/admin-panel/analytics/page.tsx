import { Suspense } from "react";
import { SiteAnalyticsView } from "@/components/templates/_shared/admin-panel/blocks/analytics/SiteAnalyticsView";

export default function Page() {
  return (
    <Suspense>
      <SiteAnalyticsView />
    </Suspense>
  );
}
