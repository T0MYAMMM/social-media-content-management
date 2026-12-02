import { Suspense } from "react";
import { InboxView } from "@/components/templates/personal-brand/slices/admin/inbox/InboxView";

export default function Page() {
  return (
    <Suspense>
      <InboxView />
    </Suspense>
  );
}
