"use client";

import * as React from "react";
import { useAction } from "convex/react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import { OAUTH_CALLBACK_PATH } from "@/convex/lib/oauthCallback";
import { useT } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { OAUTH_RETURN_KEY, OAUTH_STORAGE_KEY, googlePhotosState } from "@/lib/oauth-state";

/** Whether the browser is leaving for Google; if not, the server notice (when there was one). */
export type ConnectStart = { started: true } | { started: false; notice?: string };

/**
 * Starts the Google Photos OAuth flow for the signed-in member: asks the
 * backend for the consent URL, remembers a CSRF `state` and the page to come
 * back to, and navigates there. The shared callback route finishes the flow.
 *
 * When the flow cannot start, a toast says why and the result carries the
 * raw server notice (if there was one) so callers can react to it.
 */
export function useGooglePhotosConnect() {
  const authorize = useAction(api.features.integrations.google_photos.authorizeUrl);
  const t = useT();

  return React.useCallback(async (): Promise<ConnectStart> => {
    try {
      const state = googlePhotosState(crypto.randomUUID());
      const res = await authorize({
        redirectUri: `${window.location.origin}${OAUTH_CALLBACK_PATH}`,
        state,
      });
      if (!res.ok) {
        toast.message(translateServerMessage(res.notice, t));
        return { started: false, notice: res.notice };
      }
      sessionStorage.setItem(OAUTH_STORAGE_KEY, state);
      sessionStorage.setItem(OAUTH_RETURN_KEY, `${window.location.pathname}${window.location.search}`);
      window.location.assign(res.url);
      return { started: true };
    } catch {
      toast.error(t.oauth.startFailed);
      return { started: false };
    }
  }, [authorize, t]);
}
