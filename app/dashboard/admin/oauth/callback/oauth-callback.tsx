"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAction } from "convex/react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { OAUTH_CALLBACK_PATH } from "@/convex/lib/metaOAuth";
import { OAUTH_STORAGE_KEY } from "@/components/templates/_shared/hooks/use-meta-connect";
import { Button } from "@/components/ui/button";

const ACCOUNTS_HREF = "/dashboard/admin/accounts";

type View = { kind: "working" } | { kind: "done"; text: string } | { kind: "error"; text: string };

/** Finishes the OAuth round trip: validates `state`, exchanges `code`, returns to Accounts. */
export function OAuthCallback() {
  const params = useSearchParams();
  const router = useRouter();
  const exchangeCode = useAction(api.features.integrations.meta_oauth.exchangeCode);
  const [view, setView] = React.useState<View>({ kind: "working" });
  const started = React.useRef(false);

  React.useEffect(() => {
    if (started.current) return; // codes are single-use; never run twice (StrictMode)
    started.current = true;

    const finish = async (): Promise<void> => {
      const code = params.get("code");
      const state = params.get("state");
      const denied = params.get("error_description") || params.get("error");
      let expected: string | null = null;
      try {
        expected = sessionStorage.getItem(OAUTH_STORAGE_KEY);
        sessionStorage.removeItem(OAUTH_STORAGE_KEY);
      } catch {
        expected = null;
      }

      if (denied) {
        setView({ kind: "error", text: `Authorisation was cancelled or denied: ${denied}` });
        return;
      }
      // CSRF guard: the state we generated before leaving must come back unchanged.
      const [platform, accountId] = (state ?? "").split(".");
      if (!code || !state || !expected || state !== expected || (platform !== "instagram" && platform !== "threads") || !accountId) {
        setView({ kind: "error", text: "This connection link is invalid or has expired. Start again from Accounts." });
        return;
      }

      return exchangeCode({
        platform,
        accountId: accountId as Id<"socialAccounts">,
        code,
        redirectUri: `${window.location.origin}${OAUTH_CALLBACK_PATH}`,
      })
        .then((res) => {
          if (!res.ok) {
            setView({ kind: "error", text: res.notice });
            return;
          }
          setView({ kind: "done", text: "Connected. Taking you back to Accounts…" });
          setTimeout(() => router.replace(ACCOUNTS_HREF), 1200);
        })
        .catch(() => setView({ kind: "error", text: "Could not complete the connection. Please try again." }));
    };
    void finish();
  }, [params, router, exchangeCode]);

  return (
    <div className="reveal mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
      {view.kind === "working" && (
        <>
          <Loader2 className="size-8 animate-spin text-brand" />
          <p className="text-sm text-muted-foreground">Finishing the connection…</p>
        </>
      )}
      {view.kind === "done" && (
        <>
          <CheckCircle2 className="size-8 text-green-600 dark:text-green-400" />
          <p className="text-sm">{view.text}</p>
        </>
      )}
      {view.kind === "error" && (
        <>
          <AlertTriangle className="size-8 text-destructive" />
          <p className="text-sm text-destructive">{view.text}</p>
          <Button variant="outline" onClick={() => router.replace(ACCOUNTS_HREF)}>
            Back to Accounts
          </Button>
        </>
      )}
    </div>
  );
}
