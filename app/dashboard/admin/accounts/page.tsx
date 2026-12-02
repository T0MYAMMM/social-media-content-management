import { redirect } from "next/navigation";
import { SETTINGS_SOCIAL } from "@/components/settings/settings-nav";

// Social accounts moved into Settings.
export default function Page() {
  redirect(SETTINGS_SOCIAL);
}
