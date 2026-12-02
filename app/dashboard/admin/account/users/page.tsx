import { RequireCapability } from "@/components/auth/require-capability";
import { UsersSection } from "@/components/settings/users-section";

export default function Page() {
  return (
    <RequireCapability cap="manageMembers" headingLevel={2}>
      <UsersSection />
    </RequireCapability>
  );
}
