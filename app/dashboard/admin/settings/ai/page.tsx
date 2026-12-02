import { redirect } from "next/navigation";
import { SETTINGS_WORKSPACE } from "@/components/settings/settings-nav";

// Workspace settings moved into Settings.
export default function Page() {
  redirect(`${SETTINGS_WORKSPACE}#ai`);
}
