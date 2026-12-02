import type { Metadata } from "next";
import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n/server";
import { OAuthCallback } from "./oauth-callback";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.meta.oauthTitle };
}

// Meta / Threads redirect here with ?code&state. Lives under /dashboard so the
// admin gate has already authenticated the browser with Convex; the client
// component below hands the code to the exchangeCode action.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <OAuthCallback />
    </Suspense>
  );
}
