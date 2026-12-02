"use client";

import * as React from "react";
import { useAction, useQuery } from "convex/react";
import {
  Brain,
  Cable,
  HardDrive,
  Images,
  Instagram,
  Loader2,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { tokenStatus, type TokenStatus } from "@/convex/lib/accountTokens";
import { useMetaConnect } from "../../../hooks/use-meta-connect";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BlockHeader } from "../../ui/block-header";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";
import { translateServerMessage } from "@/lib/i18n/server-messages";

/** Admin → Integrations. Editorial warm-paper card grid showing which external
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
  icon: React.ComponentType<{ className?: string }>;
  envKeys: string[];
  action: "connect" | "sync" | "none";
};

const CARDS: CardDef[] = [
  {
    key: "instagram",
    name: "Instagram",
    icon: Instagram,
    envKeys: ["META_APP_ID", "META_APP_SECRET"],
    action: "sync",
  },
  {
    key: "threads",
    name: "Threads",
    icon: MessageCircle,
    envKeys: ["THREADS_APP_ID", "THREADS_APP_SECRET"],
    action: "sync",
  },
  {
    key: "googlePhotos",
    name: "Google Photos",
    icon: Images,
    envKeys: ["GOOGLE_PHOTOS_ACCESS_TOKEN"],
    action: "connect",
  },
  {
    key: "googleDrive",
    name: "Google Drive",
    icon: HardDrive,
    envKeys: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"],
    action: "connect",
  },
  {
    key: "anthropic",
    name: "Anthropic",
    icon: Brain,
    envKeys: ["ANTHROPIC_API_KEY"],
    action: "none",
  },
  {
    key: "openai",
    name: "OpenAI",
    icon: Sparkles,
    envKeys: ["OPENAI_API_KEY"],
    action: "none",
  },
  {
    key: "voyage",
    name: "Voyage",
    icon: Sparkles,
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
    if (card.action === "none") return;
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
        // Google sources: connecting happens in the image picker; here we just
        // surface configuration state honestly.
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

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((card) => {
          const configured = status?.[card.key] ?? false;
          const Icon = card.icon;
          return (
            <Card key={card.key} className="border-border/60 bg-card">
              <CardHeader className="gap-2">
                <div className="flex items-center justify-between">
                  <span className="flex size-9 items-center justify-center rounded-md bg-brand/10 text-brand">
                    <Icon className="size-4" />
                  </span>
                  <Badge variant={configured ? "default" : "outline"}>
                    {configured ? c.configured : c.notConnected}
                  </Badge>
                </div>
                <CardTitle className="text-base">{card.name}</CardTitle>
                <CardDescription className="text-xs">
                  {c.descriptions[card.key]}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {card.envKeys.map((k) => (
                    <code
                      key={k}
                      className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
                    >
                      {k}
                    </code>
                  ))}
                </div>
                {(card.key === "instagram" || card.key === "threads") && (() => {
                  const conn = connectionOf(card.key);
                  const state: TokenStatus = conn?.state ?? "disconnected";
                  return (
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground">
                        {c.tokenStates[STATE_KEY[state]]}
                        {conn?.account.tokenExpiresAt && (state === "active" || state === "expiring")
                          ? fmt(c.validUntil, { date: f.date(conn.account.tokenExpiresAt) })
                          : ""}
                      </p>
                      <Button
                        size="sm"
                        variant={state === "active" ? "outline" : "default"}
                        className={state === "active" ? "gap-1.5" : "gap-1.5 bg-brand text-brand-foreground"}
                        disabled={busy === card.key || !configured}
                        onClick={() => connect(card)}
                      >
                        <Cable className="size-3.5" />
                        {state === "active" || state === "expiring" || state === "expired" ? c.reconnect : c.connect}
                      </Button>
                    </div>
                  );
                })()}
                {card.action !== "none" && (
                  <Button
                    size="sm"
                    variant={configured ? "default" : "outline"}
                    className={
                      configured ? "gap-1.5 bg-brand text-brand-foreground" : "gap-1.5"
                    }
                    disabled={busy === card.key}
                    onClick={() => handle(card)}
                  >
                    {busy === card.key ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Cable className="size-3.5" />
                    )}
                    {card.action === "sync" ? c.sync : c.connect}
                  </Button>
                )}
              </CardContent>
            </Card>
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
