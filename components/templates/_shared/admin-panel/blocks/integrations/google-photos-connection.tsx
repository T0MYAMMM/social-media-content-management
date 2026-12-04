"use client";

import * as React from "react";
import { useAction, useQuery } from "convex/react";
import { Plug, Unlink } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import { useGooglePhotosConnect } from "../../../hooks/use-google-photos-connect";
import { useCanEdit } from "@/hooks/use-me";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";

/** The signed-in member's own Google Photos connection: a status line. */
export function GooglePhotosStatus() {
  const { t, f } = useI18n();
  const c = t.adminBlocks.integrations;
  const connection = useQuery(api.features.integrations.google_photos.myConnection);
  const text =
    connection === undefined
      ? c.googleChecking
      : connection.connected && connection.connectedAt
        ? fmt(c.googleConnectedSince, { date: f.date(connection.connectedAt) })
        : c.googleNotConnected;
  return <p className="text-xs text-muted-foreground">{text}</p>;
}

/**
 * Connect, or Reconnect and Disconnect, for the signed-in member (editor and
 * up). Viewers get nothing here: the status line above is their view.
 */
export function GooglePhotosActions({ configured }: { configured: boolean }) {
  const t = useI18n().t;
  const c = t.adminBlocks.integrations;
  const canEdit = useCanEdit();
  const connection = useQuery(api.features.integrations.google_photos.myConnection);
  const disconnect = useAction(api.features.integrations.google_photos.disconnect);
  const startConnect = useGooglePhotosConnect();
  const [busy, setBusy] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);

  if (!canEdit) return null;
  const connected = connection?.connected ?? false;

  const connect = async () => {
    setBusy(true);
    try {
      await startConnect();
    } finally {
      setBusy(false);
    }
  };

  const confirmDisconnect = async () => {
    setConfirming(false);
    setBusy(true);
    try {
      await disconnect({});
      toast.success(c.googleDisconnected);
    } catch (err) {
      toast.error(fmt(c.failed, { name: "Google Photos", error: String(err) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-4">
      <Button
        variant={connected ? "outline" : "default"}
        disabled={busy || !configured || connection === undefined}
        onClick={() => void connect()}
      >
        <Plug className="size-3.5" aria-hidden />
        {connected ? c.reconnect : c.connect}
      </Button>
      {connected && (
        <Button variant="outline" disabled={busy} onClick={() => setConfirming(true)}>
          <Unlink className="size-3.5" aria-hidden />
          {c.disconnect}
        </Button>
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{c.disconnectTitle}</AlertDialogTitle>
            <AlertDialogDescription>{c.disconnectBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDisconnect()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {c.disconnect}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
