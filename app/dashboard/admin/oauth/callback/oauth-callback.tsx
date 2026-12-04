"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAction } from "convex/react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { OAUTH_CALLBACK_PATH } from "@/convex/lib/oauthCallback";
import { Button } from "@/components/ui/button";
import { INTEGRATIONS_HREF } from "@/components/templates/_shared/admin-panel/feature-blocks";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { OAUTH_RETURN_KEY, OAUTH_STORAGE_KEY, parseOAuthState, safeReturnPath } from "@/lib/oauth-state";
import { SETTINGS_SOCIAL } from "@/components/settings/settings-nav";

const ACCOUNTS_HREF = SETTINGS_SOCIAL;

type View = { kind: "working" } | { kind: "done"; text: string } | { kind: "error"; text: string };
type Back = { href: string; google: boolean };

/** Reads and clears what we saved before leaving for the provider. */
function takeSaved(): { expected: string | null; returnPath: string | null } {
  try {
    const expected = sessionStorage.getItem(OAUTH_STORAGE_KEY);
    const returnPath = sessionStorage.getItem(OAUTH_RETURN_KEY);
    sessionStorage.removeItem(OAUTH_STORAGE_KEY);
    sessionStorage.removeItem(OAUTH_RETURN_KEY);
    return { expected, returnPath };
  } catch {
    return { expected: null, returnPath: null };
  }
}

/**
 * Finishes the OAuth round trip: validates `state`, then exchanges `code` with
 * the provider the state names. Meta returns to Social accounts; Google Photos
 * returns to the page that started it (a dashboard path) or Integrations.
 */
export function OAuthCallback() {
  const params = useSearchParams();
  const router = useRouter();
  const exchangeMeta = useAction(api.features.integrations.meta_oauth.exchangeCode);
  const exchangeGoogle = useAction(api.features.integrations.google_photos.exchangeCode);
  const [view, setView] = React.useState<View>({ kind: "working" });
  const [back, setBack] = React.useState<Back>({ href: ACCOUNTS_HREF, google: false });
  const started = React.useRef(false);
  const t = useT();
  const o = t.oauth;

  React.useEffect(() => {
    if (started.current) return; // codes are single-use; never run twice (StrictMode)
    started.current = true;

    const finish = async (): Promise<void> => {
      const code = params.get("code");
      const denied = params.get("error_description") || params.get("error");
      const { expected, returnPath } = takeSaved();
      // CSRF guard: the state we generated before leaving must come back unchanged.
      const parsed = parseOAuthState(params.get("state"), expected);
      const google = parsed.kind === "google";
      const home = google ? (safeReturnPath(returnPath) ?? INTEGRATIONS_HREF) : ACCOUNTS_HREF;
      setBack({ href: home, google });

      if (denied) {
        setView({ kind: "error", text: fmt(o.denied, { reason: denied }) });
        return;
      }
      if (!code || parsed.kind === "invalid") {
        setView({ kind: "error", text: o.invalid });
        return;
      }

      const redirectUri = `${window.location.origin}${OAUTH_CALLBACK_PATH}`;
      try {
        if (parsed.kind === "google") {
          const res = await exchangeGoogle({ code, redirectUri });
          if (!res.ok) {
            setView({ kind: "error", text: translateServerMessage(res.notice, t) });
            return;
          }
          toast.success(o.googleConnected);
          router.replace(home);
          return;
        }
        const res = await exchangeMeta({
          platform: parsed.platform,
          accountId: parsed.accountId as Id<"socialAccounts">,
          code,
          redirectUri,
        });
        if (!res.ok) {
          setView({ kind: "error", text: translateServerMessage(res.notice, t) });
          return;
        }
        setView({ kind: "done", text: o.connected });
        setTimeout(() => router.replace(home), 1200);
      } catch {
        setView({ kind: "error", text: o.failed });
      }
    };
    void finish();
    // Runs once per mount; the dictionary only supplies text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, router, exchangeMeta, exchangeGoogle]);

  return (
    <div className="reveal mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
      {view.kind === "working" && (
        <>
          <Loader2 className="size-8 animate-spin text-brand" />
          <p className="text-sm text-muted-foreground">{o.working}</p>
        </>
      )}
      {view.kind === "done" && (
        <>
          <CheckCircle2 className="size-8 text-success-text" />
          <p className="text-sm">{view.text}</p>
        </>
      )}
      {view.kind === "error" && (
        <>
          <AlertTriangle className="size-8 text-destructive" />
          <p className="text-sm text-destructive">{view.text}</p>
          <Button variant="outline" onClick={() => router.replace(back.href)}>
            {back.google ? t.common.back : o.back}
          </Button>
        </>
      )}
    </div>
  );
}
