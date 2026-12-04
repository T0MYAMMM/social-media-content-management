"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2 } from "lucide-react";
import { siGooglephotos } from "simple-icons";
import { Button } from "@/components/ui/button";
import type { GooglePhotosImport, GooglePhotosSource } from "../../types";
import { importSummary } from "../../lib/importSummary";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";

type Phase =
  | { kind: "idle" }
  | { kind: "opening" }
  | { kind: "waiting"; link: string | null }
  | { kind: "importing" }
  | { kind: "done"; result: GooglePhotosImport }
  | { kind: "error"; notice: string; reconnect: boolean };

/** Google Photos source tab (Picker API). The user picks photos in a Google
 *  tab; they are copied into the media library, not selected as the image.
 *  The source is INJECTED; without it the tab says Google Photos is unavailable. */
export function GooglePhotosTab({
  source,
  onImported,
}: {
  source?: GooglePhotosSource;
  /** Called when photos were copied in; the dialog closes. Without it the tab shows the result. */
  onImported?: (result: GooglePhotosImport) => void;
}) {
  const { t, f } = useI18n();
  const p = t.imagePicker;
  const [phase, setPhase] = React.useState<Phase>({ kind: "idle" });
  const popupRef = React.useRef<Window | null>(null);
  const waitingRef = React.useRef(false);
  const sourceRef = React.useRef(source);
  React.useEffect(() => {
    sourceRef.current = source;
  });

  const closePopup = () => {
    popupRef.current?.close();
    popupRef.current = null;
  };

  // Leaving the tab stops a pick that is still waiting for the user.
  React.useEffect(
    () => () => {
      if (waitingRef.current) sourceRef.current?.cancel();
      popupRef.current?.close();
    },
    [],
  );

  const choose = async () => {
    if (!source) return;
    // Open the tab inside the click so popup blockers allow it; the Picker URL comes later.
    popupRef.current = window.open("about:blank", "_blank");
    waitingRef.current = true;
    setPhase({ kind: "opening" });
    const res = await source.pick({
      onSession: (pickerUri) => {
        const url = `${pickerUri}/autoclose`;
        const popup = popupRef.current;
        if (popup && !popup.closed) {
          popup.opener = null;
          popup.location.href = url;
          setPhase({ kind: "waiting", link: null });
        } else {
          setPhase({ kind: "waiting", link: url });
        }
      },
      onImporting: () => {
        waitingRef.current = false;
        setPhase({ kind: "importing" });
      },
    });
    waitingRef.current = false;
    closePopup();
    if (res === null) setPhase({ kind: "idle" });
    else if (!("imported" in res)) setPhase({ kind: "error", notice: res.notice, reconnect: !!res.reconnect });
    else if (res.imported > 0 && onImported) {
      setPhase({ kind: "idle" });
      onImported(res);
    } else setPhase({ kind: "done", result: res });
  };

  const cancel = () => {
    source?.cancel();
    closePopup();
  };

  if (!source || source.available === false) {
    return <Panel title={p.photosUnavailable} body={p.photosUnavailableHint} />;
  }
  if (source.connected === undefined) {
    return (
      <Panel title={t.common.loading} status={<Loader2 className="size-5 animate-spin text-brand" aria-hidden />} />
    );
  }
  if (!source.connected) {
    return (
      <Panel title={p.photosNotConnected} body={p.photosConnectHint}>
        <Button type="button" onClick={() => void source.connect()}>
          {p.photosConnect}
        </Button>
      </Panel>
    );
  }

  switch (phase.kind) {
    case "opening":
    case "waiting":
      return (
        <Panel
          title={phase.kind === "opening" ? p.photosOpening : p.photosWaiting}
          body={phase.kind === "waiting" && phase.link ? p.photosPopupBlocked : undefined}
          status={<Loader2 className="size-5 animate-spin text-brand" aria-hidden />}
        >
          {phase.kind === "waiting" && phase.link && (
            <Button asChild>
              <a href={phase.link} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden /> {p.photosOpenLink}
              </a>
            </Button>
          )}
          <Button type="button" variant="outline" onClick={cancel}>
            {t.common.cancel}
          </Button>
        </Panel>
      );
    case "importing":
      return <Panel title={p.photosImporting} status={<Loader2 className="size-5 animate-spin text-brand" aria-hidden />} />;
    case "done":
      return (
        <Panel
          title={importSummary(phase.result, t, f)}
          status={<CheckCircle2 className="size-5 text-success-text" aria-hidden />}
        >
          <Button type="button" variant="outline" onClick={() => void choose()}>
            {p.photosChooseMore}
          </Button>
        </Panel>
      );
    case "error":
      return (
        <Panel title={phase.notice} status={<AlertTriangle className="size-5 text-destructive" aria-hidden />}>
          {phase.reconnect ? (
            <Button type="button" onClick={() => void source.connect()}>
              {p.photosReconnect}
            </Button>
          ) : (
            <Button type="button" onClick={() => void choose()}>
              {t.common.retry}
            </Button>
          )}
        </Panel>
      );
    default:
      return (
        <Panel title={p.photosReadyTitle} body={fmt(p.photosReadyHint, { max: f.number(source.maxItems) })}>
          <Button type="button" onClick={() => void choose()}>
            {p.photosChoose}
          </Button>
        </Panel>
      );
  }
}

/** The tab's one layout: the Google Photos mark, a status line, a hint, actions. */
function Panel({
  title,
  body,
  status,
  children,
}: {
  title: string;
  body?: string;
  status?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <span aria-hidden="true" className="grid size-10 place-items-center rounded-md bg-surface-2 text-foreground">
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" focusable="false">
          <path d={siGooglephotos.path} />
        </svg>
      </span>
      <div role="status" aria-live="polite" className="max-w-sm space-y-1">
        <p className="flex items-center justify-center gap-2 text-sm font-medium text-foreground">
          {status}
          <span>{title}</span>
        </p>
        {body && <p className="text-xs text-muted-foreground">{body}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}
