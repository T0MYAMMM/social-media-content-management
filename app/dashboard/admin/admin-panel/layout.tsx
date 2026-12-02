import type { ReactNode } from "react";
import { RequireCapability } from "@/components/auth/require-capability";

// Admin Panel is for owners and admins (owner decision). Editors and viewers
// get an explanation instead of the tools; the server enforces the same rule.
export default function AdminPanelLayout({ children }: { children: ReactNode }) {
  return <RequireCapability cap="manageWorkspace">{children}</RequireCapability>;
}
