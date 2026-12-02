import { redirect } from "next/navigation";
import { SETTINGS_USERS } from "@/components/settings/settings-nav";

// Members and invites moved into Settings.
export default function Page() {
  redirect(SETTINGS_USERS);
}
