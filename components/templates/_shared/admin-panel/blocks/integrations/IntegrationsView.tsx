"use client";

import * as React from "react";
import { useAction, useQuery } from "convex/react";
import { ListChecks, Loader2, Plug, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { tokenStatus, type TokenStatus } from "@/convex/lib/accountTokens";
import { useMetaConnect } from "../../../hooks/use-meta-connect";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BlockHeader } from "../../ui/block-header";
import { TONES } from "../../ui/tones";
import { SERVICE_MARKS, ServiceMarkTile } from "./brand-marks";
import { GooglePhotosActions, GooglePhotosStatus } from "./google-photos-connection";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";
import { translateServerMessage } from "@/lib/i18n/server-messages";

/** Admin → Integrations. Card grid showing which external
 *  services are configured (from features.integrations.status.get) plus a
 *  Connect/Sync action per service. Everything is KEY-GUARDED server-side:
 *  actions return { ok, notice } and we toast the result so the UI degrades
 *  gracefully when keys are absent. */

type StatusKey =
  | "instagram"
  | "threads"
  | "googlePhotos"
  | "googleDrive"
  | "voyage"
  | "openai"
  | "anthropic";

type Status = Record<StatusKey, boolean>;

type CardDef = {
  key: StatusKey;
  name: string;
  envKeys: string[];
  /** A key the service falls back to when its own key is unset. */
  fallbackKey?: string;
  /** "google-photos": the member's own OAuth connection (Connect / Disconnect). */
  action: "connect" | "sync" | "google-photos" | "none";
};

const CARDS: CardDef[] = [
  {
    key: "instagram",
    name: "Instagram",
    envKeys: ["META_APP_ID", "META_APP_SECRET"],
    action: "sync",
  },
  {
    key: "threads",
    name: "Threads",
    envKeys: ["THREADS_APP_ID", "THREADS_APP_SECRET"],
    action: "sync",
  },
  {
    key: "googlePhotos",
    name: "Google Photos",
    envKeys: ["GOOGLE_PHOTOS_CLIENT_ID", "GOOGLE_PHOTOS_CLIENT_SECRET"],
    action: "google-photos",
  },
  {
    key: "googleDrive",
    name: "Google Drive",
    envKeys: ["GOOGLE_DRIVE_ACCESS_TOKEN"],
    action: "connect",
  },
  {
    key: "anthropic",
    name: "Anthropic",
    envKeys: ["ANTHROPIC_API_KEY"],
    action: "none",
  },
  {
    key: "openai",
    name: "OpenAI",
    envKeys: ["OPENAI_API_KEY"],
    action: "none",
  },
  {
    key: "voyage",
    name: "Voyage",
    envKeys: ["VOYAGE_API_KEY"],
    action: "none",
  },
];

/** Dictionary key for each token state. */
const STATE_KEY: Record<TokenStatus, "disconnected" | "noToken" | "active" | "expiring" | "expired"> = {
  disconnected: "disconnected",
  no_token: "noToken",
  active: "active",
  expiring: "expiring",
  expired: "expired",
};

export function IntegrationsView() {
  const [status, setStatus] = React.useState<Status | null>(null);
  const [busy, setBusy] = React.useState<StatusKey | null>(null);
  const { t, f } = useI18n();
  const c = t.adminBlocks.integrations;

  const getStatus = useAction(api.features.integrations.status.get);
  const syncInstagram = useAction(api.features.integrations.instagram.syncInstagram);
  const syncThreads = useAction(api.features.integrations.threads.syncThreads);
  const accounts = useQuery(api.accounts.list);
  const startConnect = useMetaConnect();

  React.useEffect(() => {
    let active = true;
    getStatus({})
      .then((s) => {
        if (active) setStatus(s as Status);
      })
      .catch(() => {
        if (active) setStatus(null);
      });
    return () => {
      active = false;
    };
  }, [getStatus]);

  const configuredCount = status
    ? Object.values(status).filter(Boolean).length
    : 0;

  // Connection state per Meta platform, from the redacted accounts query.
  const connectionOf = (key: StatusKey) => {
    const account = (accounts ?? []).find((a) => a.platform === key);
    if (!account) return null;
    const state = tokenStatus({
      connected: account.connected,
      hasToken: account.hasToken,
      tokenExpiresAt: account.tokenExpiresAt,
    });
    return { account, state };
  };

  const connect = async (card: CardDef) => {
    const conn = connectionOf(card.key);
    if (!conn) {
      toast.error(fmt(c.addAccountFirst, { name: card.name }));
      return;
    }
    setBusy(card.key);
    try {
      await startConnect(card.key as "instagram" | "threads", conn.account._id);
    } finally {
      setBusy(null);
    }
  };

  const handle = async (card: CardDef) => {
    if (card.action === "none" || card.action === "google-photos") return;
    setBusy(card.key);
    try {
      if (card.key === "instagram" || card.key === "threads") {
        const account = (accounts ?? []).find(
          (a) => a.platform === (card.key === "instagram" ? "instagram" : "threads"),
        );
        if (!account) {
          toast.error(fmt(c.noAccount, { name: card.name }));
          return;
        }
        const fn = card.key === "instagram" ? syncInstagram : syncThreads;
        const res = await fn({ accountId: account._id });
        if (res.ok) toast.success(fmt(c.synced, { name: card.name }));
        else toast.message(translateServerMessage(res.notice, t));
      } else {
        // Google Drive: a server key, nothing to connect here; surface the
        // configuration state honestly.
        toast.message(
          status?.[card.key]
            ? fmt(c.googleConfigured, { name: card.name })
            : fmt(c.googleMissing, { name: card.name, keys: card.envKeys.join(" / ") }),
        );
      }
    } catch (err) {
      toast.error(fmt(c.failed, { name: card.name, error: String(err) }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="reveal space-y-6 p-6">
      <BlockHeader
        title={c.title}
        meta={status ? fmt(c.meta, { configured: configuredCount, total: CARDS.length }) : c.checking}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CARDS.map((card) => {
          const configured = status?.[card.key] ?? false;
          const meta = card.key === "instagram" || card.key === "threads";
          const conn = meta ? connectionOf(card.key) : null;
          const state: TokenStatus = conn?.state ?? "disconnected";
          const linked = state === "active" || state === "expiring" || state === "expired";
          const working = busy === card.key;
          return (
            <section
              key={card.key}
              aria-labelledby={`integration-${card.key}`}
              className="flex h-full flex-col gap-4 rounded-lg border border-border bg-card p-5"
            >
              <header className="flex items-start gap-3">
                <ServiceMarkTile mark={SERVICE_MARKS[card.key]} />
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 id={`integration-${card.key}`} className="text-base font-semibold leading-tight">
                    {card.name}
                  </h2>
                  <Badge
                    variant="outline"
                    className={configured ? TONES.success.badge : TONES.neutral.badge}
                  >
                    {configured ? c.configured : c.notConfigured}
                  </Badge>
                </div>
              </header>

              <p className="text-sm text-muted-foreground">{c.descriptions[card.key]}</p>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">{c.keys}</p>
                <ul className="flex flex-col items-start gap-1">
                  {card.envKeys.map((k) => (
                    <li key={k}>
                      <code className="rounded-sm bg-muted px-1.5 py-0.5 text-xs break-all">{k}</code>
                    </li>
                  ))}
                </ul>
                {card.fallbackKey && (
                  <p className="text-xs text-muted-foreground">
                    {rich(c.fallback, {
                      key: <code className="rounded-sm bg-muted px-1 py-0.5 text-xs break-all">{card.fallbackKey}</code>,
                    })}
                  </p>
                )}
              </div>

              {meta && (
                <p className="text-xs text-muted-foreground">
                  {c.tokenStates[STATE_KEY[state]]}
                  {conn?.account.tokenExpiresAt && (state === "active" || state === "expiring")
                    ? fmt(c.validUntil, { date: f.date(conn.account.tokenExpiresAt) })
                    : ""}
                </p>
              )}

              {card.action === "google-photos" && <GooglePhotosStatus />}

              {card.action === "google-photos" && <GooglePhotosActions configured={configured} />}

              {(card.action === "connect" || card.action === "sync") && (
                <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-4">
                  {meta ? (
                    <>
                      <Button
                        variant={state === "active" ? "outline" : "default"}
                        disabled={working || !configured}
                        onClick={() => connect(card)}
                      >
                        <Plug className="size-3.5" aria-hidden />
                        {linked ? c.reconnect : c.connect}
                      </Button>
                      <Button variant="outline" disabled={working} onClick={() => handle(card)}>
                        <RefreshCw className={cn("size-3.5", working && "animate-spin")} aria-hidden />
                        {c.sync}
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" disabled={working} onClick={() => handle(card)}>
                      {working ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <ListChecks className="size-3.5" aria-hidden />
                      )}
                      {c.checkSetup}
                    </Button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        {rich(c.footer, {
          command: (
            <code className="rounded bg-muted px-1 py-0.5 text-xs">npx convex env set &lt;KEY&gt; &lt;value&gt;</code>
          ),
          prefix: <code className="rounded bg-muted px-1 py-0.5 text-xs">NEXT_PUBLIC_</code>,
        })}
      </p>
    </div>
  );
}
