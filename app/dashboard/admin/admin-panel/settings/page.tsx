import { redirect } from "next/navigation";
import { SETTINGS_WORKSPACE } from "@/components/settings/settings-nav";

// The demo workspace settings page was replaced by Settings > Workspace.
export default function Page() {
  redirect(SETTINGS_WORKSPACE);
}
