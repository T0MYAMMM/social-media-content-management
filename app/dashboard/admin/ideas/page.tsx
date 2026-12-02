import { Suspense } from "react";
import { IdeasView } from "@/components/templates/personal-brand/slices/admin/ideas/IdeasView";

export default function Page() {
  return (
    <Suspense>
      <IdeasView />
    </Suspense>
  );
}
