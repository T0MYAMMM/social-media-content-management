"use client";

import * as React from "react";
import { useAction } from "convex/react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import { OAUTH_CALLBACK_PATH } from "@/convex/lib/metaOAuth";
import { useT } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { OAUTH_STORAGE_KEY, metaState } from "@/lib/oauth-state";

export { OAUTH_STORAGE_KEY };

/**
 * Starts the Meta (Instagram) / Threads OAuth flow for an account: asks the
 * backend for the dialog URL, remembers a CSRF `state`, and navigates there.
 * The callback route (app/dashboard/admin/oauth/callback) completes the flow.
 */
export function useMetaConnect() {
  const authorize = useAction(api.features.integrations.meta_oauth.authorizeUrl);
  const t = useT();

  return React.useCallback(
    async (platform: "instagram" | "threads", accountId: string): Promise<void> => {
      try {
        const state = metaState(platform, accountId, crypto.randomUUID());
        const res = await authorize({
          platform,
          redirectUri: `${window.location.origin}${OAUTH_CALLBACK_PATH}`,
          state,
        });
        if (!res.ok) {
          toast.message(translateServerMessage(res.notice, t));
          return;
        }
        sessionStorage.setItem(OAUTH_STORAGE_KEY, state);
        window.location.assign(res.url);
      } catch {
        toast.error(t.oauth.startFailed);
      }
    },
    [authorize, t],
  );
}
