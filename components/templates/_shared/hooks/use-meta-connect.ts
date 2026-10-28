"use client";

import * as React from "react";
import { useAction } from "convex/react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import { OAUTH_CALLBACK_PATH } from "@/convex/lib/metaOAuth";

export const OAUTH_STORAGE_KEY = "cadence.oauth.state";

/**
 * Starts the Meta (Instagram) / Threads OAuth flow for an account: asks the
 * backend for the dialog URL, remembers a CSRF `state`, and navigates there.
 * The callback route (app/dashboard/admin/oauth/callback) completes the flow.
 */
export function useMetaConnect() {
  const authorize = useAction(api.features.integrations.meta_oauth.authorizeUrl);

  return React.useCallback(
    async (platform: "instagram" | "threads", accountId: string): Promise<void> => {
      try {
        const state = `${platform}.${accountId}.${crypto.randomUUID()}`;
        const res = await authorize({
          platform,
          redirectUri: `${window.location.origin}${OAUTH_CALLBACK_PATH}`,
          state,
        });
        if (!res.ok) {
          toast.message(res.notice);
          return;
        }
        sessionStorage.setItem(OAUTH_STORAGE_KEY, state);
        window.location.assign(res.url);
      } catch {
        toast.error("Could not start the connection. Please try again.");
      }
    },
    [authorize],
  );
}
