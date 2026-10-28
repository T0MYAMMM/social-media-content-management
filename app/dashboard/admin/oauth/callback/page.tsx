import { Suspense } from "react";
import { OAuthCallback } from "./oauth-callback";

export const metadata = { title: "Connecting account" };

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
