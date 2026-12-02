import { Suspense } from "react";
import { WebhooksView } from "@/components/templates/_shared/admin-panel/blocks/webhooks/WebhooksView";

export default function Page() {
  return (
    <Suspense>
      <WebhooksView />
    </Suspense>
  );
}
