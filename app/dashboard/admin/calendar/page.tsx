import { Suspense } from "react";
import { CalendarView } from "@/components/templates/personal-brand/slices/admin/calendar/CalendarView";

export default function Page() {
  return (
    <Suspense>
      <CalendarView />
    </Suspense>
  );
}
