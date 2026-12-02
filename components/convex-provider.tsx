"use client";

// Convex client + Convex Auth provider for the whole app.
//
// Why not ConvexAuthNextjsProvider? Postmortem 5.2: it crashes during static
// prerender (calls useConvexAuth() with undefined context). The plain
// ConvexAuthProvider is safe to render on the server: it only touches
// `window` and storage inside effects and callbacks.
//
// Auth actions are routed through HTTP (not WebSocket) so signIn / signOut
// work even when the client hasn't established its WS yet.

import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import { ConvexHttpClient } from "convex/browser";
import { useState, type ReactNode } from "react";
import { OAUTH_CALLBACK_PATH } from "@/convex/lib/metaOAuth";

// Meta/Threads redirect back with `?code=...`. Convex Auth treats any `?code=`
// as one of ITS sign-in codes, fails to verify it and signs the user out; the
// OAuth callback route must therefore be left alone.
const handleAuthCode = (): boolean => window.location.pathname !== OAUTH_CALLBACK_PATH;

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const [convex] = useState(() => {
    // Always construct a client so `useQuery` ALWAYS has a ConvexProvider above
    // it and can never throw "Could not find Convex client". If the env var is
    // missing (misconfig), fall back to a non-connecting placeholder — queries
    // stay in the loading state instead of crashing the page.
    const url = process.env.NEXT_PUBLIC_CONVEX_URL || "https://placeholder.convex.cloud";
    const client = new ConvexReactClient(url);
    const http = new ConvexHttpClient(url);
    const orig = client.action.bind(client);
    (client as unknown as { action: typeof client.action }).action = ((ref, args) => {
      const name = (ref as unknown as { _name?: string })?._name ?? String(ref);
      return typeof name === "string" && name.startsWith("auth:")
        ? http.action(ref, args)
        : orig(ref, args);
    }) as typeof client.action;
    return client;
  });

  // The auth provider is rendered on the server and on the client alike. It used
  // to be added only after mount, which moved `children` under a new parent and
  // made React unmount and remount the whole page once on every load.
  return (
    <ConvexAuthProvider client={convex} shouldHandleCode={handleAuthCode}>
      {children}
    </ConvexAuthProvider>
  );
}
