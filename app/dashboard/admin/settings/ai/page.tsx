import { redirect } from "next/navigation";
import { AI_CONFIG_HREF } from "@/components/templates/_shared/admin-panel/feature-blocks";

// Copilot settings live in Admin Panel > AI Config.
export default function Page() {
  redirect(AI_CONFIG_HREF);
}
