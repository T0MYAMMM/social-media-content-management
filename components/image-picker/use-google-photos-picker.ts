"use client";

import * as React from "react";
import { useAction, useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import {
  GOOGLE_KEY_REQUIRED_NOTICE,
  GOOGLE_NOT_CONFIGURED_NOTICE,
  GOOGLE_NOT_CONNECTED_NOTICE,
  GOOGLE_PICKER_TIMEOUT_NOTICE,
  GOOGLE_RECONNECT_NOTICE,
  GOOGLE_SCOPE_MISSING_NOTICE,
} from "@/convex/lib/googleOAuth";
import { MAX_PICK_ITEMS } from "@/convex/lib/googlePhotosPicker";
import { useGooglePhotosConnect } from "@/components/templates/_shared/hooks/use-google-photos-connect";
import { useCan } from "@/hooks/use-me";
import { useT } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { runPickerSession, type PickerBackend } from "./lib/pickerSession";
import type { GooglePhotosPickHandlers, GooglePhotosSource } from "./types";

const SETUP_NOTICES = new Set([GOOGLE_NOT_CONFIGURED_NOTICE, GOOGLE_KEY_REQUIRED_NOTICE]);
const RECONNECT_NOTICES = new Set([GOOGLE_NOT_CONNECTED_NOTICE, GOOGLE_RECONNECT_NOTICE, GOOGLE_SCOPE_MISSING_NOTICE]);

/**
 * The app's Google Photos source for the image picker: the member's own
 * connection, OAuth connect, and one Picker round at a time (create, poll,
 * import). A pick waiting for the user stops on cancel() or unmount.
 */
export function useGooglePhotosPicker(): GooglePhotosSource {
  const t = useT();
  const connection = useQuery(api.features.integrations.google_photos.myConnection);
  const canManage = useCan("manageWorkspace");
  const getStatus = useAction(api.features.integrations.status.get);
  const create = useAction(api.features.integrations.google_photos.createPickerSession);
  const poll = useAction(api.features.integrations.google_photos.pollPickerSession);
  const importMedia = useAction(api.features.integrations.google_photos.importPickedMedia);
  const cancelSession = useAction(api.features.integrations.google_photos.cancelPickerSession);
  const startConnect = useGooglePhotosConnect();
  // Admins can read the setup status; editors learn it from a setup notice.
  const [available, setAvailable] = React.useState<boolean | undefined>(undefined);
  const abortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    if (!canManage) return;
    let live = true;
    getStatus({})
      .then((s) => {
        if (live) setAvailable(s.googlePhotos);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [canManage, getStatus]);

  React.useEffect(() => () => abortRef.current?.abort(), []);

  const backend = React.useMemo<PickerBackend>(
    () => ({
      create: () => create({}),
      poll: (sessionId) => poll({ sessionId }),
      importMedia: (sessionId) => importMedia({ sessionId }),
      cancel: (sessionId) => cancelSession({ sessionId }),
    }),
    [create, poll, importMedia, cancelSession],
  );

  const connect = React.useCallback(async () => {
    const res = await startConnect();
    if (!res.started && res.notice && SETUP_NOTICES.has(res.notice)) setAvailable(false);
  }, [startConnect]);

  const pick = React.useCallback(
    async (handlers: GooglePhotosPickHandlers) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const outcome = await runPickerSession(backend, { signal: controller.signal, ...handlers });
      if (abortRef.current === controller) abortRef.current = null;

      switch (outcome.kind) {
        case "imported": {
          const { notice, ...counts } = outcome.result;
          return notice ? { ...counts, notice: translateServerMessage(notice, t) } : counts;
        }
        case "cancelled":
          return null;
        case "timeout":
          return { notice: translateServerMessage(GOOGLE_PICKER_TIMEOUT_NOTICE, t) };
        case "failed":
          return { notice: t.imagePicker.photosFailed };
        case "notice":
          if (SETUP_NOTICES.has(outcome.notice)) setAvailable(false);
          return {
            notice: translateServerMessage(outcome.notice, t),
            reconnect: RECONNECT_NOTICES.has(outcome.notice),
          };
      }
    },
    [backend, t],
  );

  const cancel = React.useCallback(() => abortRef.current?.abort(), []);

  return { available, connected: connection?.connected, maxItems: MAX_PICK_ITEMS, connect, pick, cancel };
}
