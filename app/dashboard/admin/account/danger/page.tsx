import { RequireCapability } from "@/components/auth/require-capability";
import { DangerSection } from "@/components/settings/danger-section";

export default function Page() {
  return (
    <RequireCapability cap="manageWorkspace" headingLevel={2}>
      <DangerSection />
    </RequireCapability>
  );
}
