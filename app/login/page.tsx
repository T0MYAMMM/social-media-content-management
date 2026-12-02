import { redirect } from "next/navigation";
import { INVITE_PARAM } from "@/lib/auth/invite-code";

// Admin login lives in the dashboard gate; /login is a friendly alias that
// keeps an invite code (/login?invite=CODE) on the way.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const invite = (await searchParams)[INVITE_PARAM];
  const code = typeof invite === "string" ? invite : "";
  redirect(code ? `/dashboard/admin?${INVITE_PARAM}=${encodeURIComponent(code)}` : "/dashboard/admin");
}
