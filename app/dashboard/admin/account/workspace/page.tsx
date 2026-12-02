import { RequireCapability } from "@/components/auth/require-capability";
import { WorkspaceSection } from "@/components/settings/workspace-section";

export default function Page() {
  return (
    <RequireCapability cap="manageWorkspace" headingLevel={2}>
      <WorkspaceSection />
    </RequireCapability>
  );
}
