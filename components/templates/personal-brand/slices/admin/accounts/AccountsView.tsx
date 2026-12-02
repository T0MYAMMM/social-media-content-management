"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useAction, useQuery } from "convex/react";
import {
  Instagram,
  AtSign,
  RefreshCw,
  Plus,
  Trash2,
  Users,
  CheckCircle2,
  Plug,
  ShieldCheck,
  Loader2,
  Link2,
  Unlink,
  AlertTriangle,
  Lock,
} from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { tokenStatus, type TokenStatus } from "@/convex/lib/accountTokens";
import { useMetaConnect } from "@/components/templates/_shared/hooks/use-meta-connect";
import { INTEGRATIONS_HREF } from "@/components/templates/_shared/admin-panel/feature-blocks";

import {
  useAccounts,
  useStore,
  nid,
} from "@/components/templates/personal-brand/shared/store";
import type { SocialAccount, Platform } from "@/components/templates/personal-brand/shared/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { useMe } from "@/hooks/use-me";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";
import { fmt } from "@/lib/i18n/format";
import { useI18n, useT } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";
import { translateServerMessage } from "@/lib/i18n/server-messages";

const platformMeta: Record<Platform, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  instagram: { label: "Instagram", icon: Instagram },
  threads: { label: "Threads", icon: AtSign },
};

function initials(name: string): string {
  const clean = name.replace(/^@/, "").replace(/[._-]+/g, " ").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}


/* -------------------------------------------------------------------------- */
/* Account card                                                               */
/* -------------------------------------------------------------------------- */

function ConnectionBadge({ status, expiresAt, now }: { status: TokenStatus; expiresAt?: number; now: number }) {
  const { t, f } = useI18n();
  const a = t.accounts;
  switch (status) {
    case "active":
      return (
        <Badge variant="outline" className="gap-1 border-transparent bg-success-tint font-normal text-success-ink">
          <CheckCircle2 className="size-3" />
          {a.connected}
        </Badge>
      );
    case "expiring": {
      const days = Math.max(1, Math.ceil(((expiresAt ?? 0) - now) / 86_400_000));
      return (
        <Badge variant="outline" className="gap-1 border-transparent bg-warning-tint font-normal text-warning-ink">
          <AlertTriangle className="size-3" />
          {f.plural(days, a.expiresIn)}
        </Badge>
      );
    }
    case "expired":
      return (
        <Badge variant="outline" className="gap-1 border-transparent bg-danger-tint font-normal text-danger-ink">
          <AlertTriangle className="size-3" />
          {a.tokenExpired}
        </Badge>
      );
    case "no_token":
      return (
        <Badge variant="secondary" className="font-normal">
          {a.notAuthorised}
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="font-normal">
          {a.disconnected}
        </Badge>
      );
  }
}

function AccountCard({
  account,
  onConnect,
  onDisconnect,
  onSync,
  onDelete,
  busy,
  canManage,
  canSync,
}: {
  account: SocialAccount;
  onConnect: () => void;
  onDisconnect: () => void;
  onSync: () => void;
  onDelete: () => void;
  busy: "connect" | "sync" | null;
  /** Owner/admin: connect, disconnect and remove. */
  canManage: boolean;
  /** Editor and up: pull fresh analytics. */
  canSync: boolean;
}) {
  const { label, icon: Icon } = platformMeta[account.platform];
  const [now] = React.useState(() => Date.now());
  const status = tokenStatus(
    { connected: account.connected, hasToken: !!account.hasToken, tokenExpiresAt: account.tokenExpiresAt },
    now,
  );
  const live = status === "active" || status === "expiring";
  const { t, f } = useI18n();
  const a = t.accounts;
  const followers = f.compact(account.followers);
  const following = f.compact(account.following);
  const handle = account.handle.replace(/^@/, "");
  const name = account.displayName || handle;
  // Fixed order on every card: identity, badges, stats, meta, then the actions
  // pinned to the bottom so cards in one grid row line up.
  return (
    <div className="flex h-full min-w-0 flex-col rounded-lg border border-border/60 bg-card p-4 transition hover:border-border">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar className="size-11 shrink-0">
          {account.avatarUrl ? <AvatarImage src={account.avatarUrl} alt={name} /> : null}
          <AvatarFallback>{initials(name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold" title={name}>
            {name}
          </p>
          <p className="truncate text-xs text-muted-foreground" title={`@${handle}`}>
            @{handle}
          </p>
        </div>
      </div>

      <div className="mt-3 flex min-w-0 items-center gap-2 overflow-hidden">
        <Badge variant="outline" className="shrink-0 gap-1 font-normal">
          <Icon className="size-3" />
          {label}
        </Badge>
        <ConnectionBadge status={status} expiresAt={account.tokenExpiresAt} now={now} />
      </div>

      <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Users className="size-3.5" aria-hidden />
          {rich(a.followers, { count: <span className="font-medium text-foreground">{followers}</span> })}
        </span>
        <span>{rich(a.following, { count: <span className="font-medium text-foreground">{following}</span> })}</span>
      </div>

      <div className="mt-1 flex-1 space-y-1 text-xs text-muted-foreground">
        <p>
          {account.lastSyncedAt ? fmt(a.syncedAgo, { when: f.relative(account.lastSyncedAt) }) : a.neverSynced}
          {account.tokenExpiresAt && live ? fmt(a.validUntil, { date: f.date(account.tokenExpiresAt) }) : ""}
        </p>
        {status === "no_token" && (
          <p>{fmt(a.connectWith, { provider: account.platform === "instagram" ? "Meta" : "Threads" })}</p>
        )}
        {status === "expired" && <p className="text-destructive">{a.expiredWarning}</p>}
      </div>

      {(canManage || canSync) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          <div className="flex flex-wrap items-center gap-1">
            {canManage && (
              <Button
                variant={live ? "ghost" : "default"}
                size="sm"
                className="gap-1.5 text-xs"
                disabled={busy !== null}
                onClick={onConnect}
              >
                {busy === "connect" ? <Loader2 className="size-3.5 animate-spin" /> : <Link2 className="size-3.5" />}
                {live ? a.reconnect : status === "disconnected" ? a.connect : a.authorise}
              </Button>
            )}
            {canManage && account.connected && (
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={onDisconnect}>
                <Unlink className="size-3.5" />
                {a.disconnect}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {canSync && (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-xs"
                disabled={busy !== null || status === "disconnected" || status === "expired"}
                onClick={onSync}
              >
                <RefreshCw className={cn("size-3.5", busy === "sync" && "animate-spin")} />
                {a.syncNow}
              </Button>
            )}
            {canManage && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-danger-text"
                onClick={onDelete}
                aria-label={fmt(a.removeHandle, { handle })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Connect guide                                                              */
/* -------------------------------------------------------------------------- */

/**
 * How connecting works, as three short steps. Admins get the way to
 * Integrations (where the app keys live); everyone else is told who connects.
 */
function ConnectGuide({ canManage }: { canManage: boolean }) {
  const a = useT().accounts;
  const s = a.explainerSteps;
  const steps = [
    { title: s.add, body: s.addBody },
    { title: s.connect, body: s.connectBody },
    { title: s.sync, body: s.syncBody },
  ];
  return (
    <Alert role="note" className="gap-y-3">
      <ShieldCheck aria-hidden className="text-accent-ink" />
      <AlertTitle className="line-clamp-none">{a.explainerTitle}</AlertTitle>
      <AlertDescription className="gap-3">
        <ol className="grid w-full gap-2 sm:grid-cols-3 sm:gap-4">
          {steps.map((step, i) => (
            <li key={step.title} className="flex min-w-0 gap-2.5">
              <span
                aria-hidden
                className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-foreground tabular-nums"
              >
                {i + 1}
              </span>
              <span className="min-w-0 text-xs leading-relaxed">
                <span className="block font-medium text-foreground">{step.title}</span>
                {step.body}
              </span>
            </li>
          ))}
        </ol>
        {canManage ? (
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href={INTEGRATIONS_HREF}>
              <Plug aria-hidden />
              {a.explainerAction}
            </Link>
          </Button>
        ) : (
          <p className="text-xs">{a.explainerMember}</p>
        )}
      </AlertDescription>
    </Alert>
  );
}

/* -------------------------------------------------------------------------- */
/* Add dialog                                                                 */
/* -------------------------------------------------------------------------- */

function AddAccountDialog({ onAdd }: { onAdd: (a: SocialAccount) => void }) {
  const [openDlg, setOpenDlg] = React.useState(false);
  const [handle, setHandle] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [platform, setPlatform] = React.useState<Platform>("instagram");
  const [handleError, setHandleError] = React.useState<string | null>(null);
  const t = useT();
  const a = t.accounts;

  const reset = () => {
    setHandleError(null);
    setHandle("");
    setDisplayName("");
    setPlatform("instagram");
  };

  const submit = () => {
    const h = handle.trim().replace(/^@/, "");
    if (!h) {
      setHandleError(a.handleRequired);
      document.getElementById("add-handle")?.focus();
      return;
    }
    onAdd({
      id: nid("acct"),
      platform,
      handle: h,
      displayName: displayName.trim() || h,
      avatarUrl: "",
      followers: 0,
      following: 0,
      connected: false,
    });
    toast.success(fmt(a.added, { handle: h }));
    reset();
    setOpenDlg(false);
  };

  return (
    <Dialog
      open={openDlg}
      onOpenChange={(o) => {
        setOpenDlg(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button className="gap-1.5 bg-brand text-brand-foreground hover:bg-brand/90">
          <Plus className="size-4" />
          {a.addAccount}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{a.addTitle}</DialogTitle>
          <DialogDescription>{a.addDescription}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="add-platform">{a.platform}</Label>
            <Select value={platform} onValueChange={(v) => setPlatform(v as Platform)}>
              <SelectTrigger id="add-platform">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="instagram">Instagram</SelectItem>
                <SelectItem value="threads">Threads</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-handle">{a.handle}</Label>
            <Input
              id="add-handle"
              value={handle}
              onChange={(e) => {
                setHandle(e.target.value);
                if (handleError) setHandleError(null);
              }}
              placeholder={a.handlePlaceholder}
              aria-invalid={handleError ? true : undefined}
              aria-describedby={handleError ? "add-handle-error" : undefined}
            />
            {handleError && (
              <p id="add-handle-error" className="text-xs font-medium text-danger-text">
                {handleError}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-name">{a.displayName}</Label>
            <Input
              id="add-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={a.displayNamePlaceholder}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpenDlg(false)}>
            {t.common.cancel}
          </Button>
          <Button className="bg-brand text-brand-foreground hover:bg-brand/90" onClick={submit}>
            {a.addAccount}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* View                                                                       */
/* -------------------------------------------------------------------------- */

export function AccountsView() {
  const accounts = useAccounts();
  const { dispatch } = useStore();
  const { t, f } = useI18n();
  const a = t.accounts;
  const me = useMe();
  const canManage = !!me?.capabilities.manageWorkspace;
  const canSync = !!me?.capabilities.editContent;
  const [pendingDelete, setPendingDelete] = React.useState<SocialAccount | null>(null);
  const [pendingDisconnect, setPendingDisconnect] = React.useState<SocialAccount | null>(null);
  const scheduled = useQuery(
    api.accounts.scheduledCount,
    pendingDisconnect ? { platform: pendingDisconnect.platform } : "skip",
  );

  const groups: { platform: Platform; rows: SocialAccount[] }[] = [
    { platform: "instagram", rows: accounts.filter((a) => a.platform === "instagram") },
    { platform: "threads", rows: accounts.filter((a) => a.platform === "threads") },
  ];

  const startConnect = useMetaConnect();
  const syncInstagram = useAction(api.features.integrations.instagram.syncInstagram);
  const syncThreads = useAction(api.features.integrations.threads.syncThreads);
  const [busy, setBusy] = React.useState<{ id: string; kind: "connect" | "sync" } | null>(null);

  const disconnect = (acct: SocialAccount) => {
    void dispatch({ type: "account.setConnected", id: acct.id, connected: false }).then((ok) => {
      if (ok) toast(fmt(a.disconnectedToast, { handle: acct.handle.replace(/^@/, "") }));
    });
  };

  // Start OAuth: the callback route (app/dashboard/admin/oauth/callback) finishes it.
  const connect = async (acct: SocialAccount) => {
    setBusy({ id: acct.id, kind: "connect" });
    try {
      await startConnect(acct.platform, acct.id);
    } finally {
      setBusy(null);
    }
  };

  const sync = async (acct: SocialAccount) => {
    setBusy({ id: acct.id, kind: "sync" });
    try {
      const accountId = acct.id as Id<"socialAccounts">;
      const res =
        acct.platform === "instagram" ? await syncInstagram({ accountId }) : await syncThreads({ accountId });
      if (res.ok) toast.success(fmt(a.syncedToast, { handle: acct.handle.replace(/^@/, "") }));
      else toast.error(translateServerMessage(res.notice, t));
    } catch {
      toast.error(a.syncFailed);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="reveal space-y-6">
      <SettingsHeader
        title={a.title}
        description={a.intro}
        actions={
          canManage ? <AddAccountDialog onAdd={(acct) => dispatch({ type: "account.upsert", account: acct })} /> : null
        }
      />
      {me && !canManage && (
        <p className="flex items-start gap-2 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          {canSync ? t.readOnly.adminOnly : t.readOnly.viewer}
        </p>
      )}

      <ConnectGuide canManage={canManage} />

      {accounts.length === 0 ? (
        <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/60 bg-card/50 py-12 text-center">
          <Plug className="size-8 text-muted-foreground/60" />
          <div className="space-y-1">
            <p className="text-sm font-medium">{a.emptyTitle}</p>
            <p className="text-xs text-muted-foreground">{a.emptyBody}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map(({ platform, rows }) => {
            const { label, icon: Icon } = platformMeta[platform];
            return (
              <section key={platform} className="space-y-3">
                <div className="flex items-center gap-2">
                  <Icon className="size-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold">{label}</h2>
                  <Badge variant="secondary" className="font-normal">
                    {rows.length}
                  </Badge>
                </div>
                {rows.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border/60 px-4 py-6 text-center text-xs text-muted-foreground">
                    {fmt(a.noPlatformAccounts, { platform: label })}
                  </p>
                ) : (
                  <div className={cn("grid gap-3", "sm:grid-cols-2")}>
                    {rows.map((acct) => (
                      <AccountCard
                        key={acct.id}
                        account={acct}
                        busy={busy?.id === acct.id ? busy.kind : null}
                        onConnect={() => void connect(acct)}
                        onDisconnect={() => setPendingDisconnect(acct)}
                        onSync={() => void sync(acct)}
                        onDelete={() => setPendingDelete(acct)}
                        canManage={canManage}
                        canSync={canSync}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!pendingDisconnect} onOpenChange={(o) => !o && setPendingDisconnect(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{a.disconnectTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDisconnect ? (
                <>
                  {rich(a.disconnectBody, {
                    handle: <span className="font-medium">@{pendingDisconnect.handle.replace(/^@/, "")}</span>,
                    platform: platformMeta[pendingDisconnect.platform].label,
                  })}
                  {scheduled && scheduled.count > 0 ? (
                    <>
                      {" "}
                      <span className="font-medium text-foreground">
                        {scheduled.capped
                          ? fmt(a.scheduledAffectedCapped, { count: scheduled.count })
                          : f.plural(scheduled.count, a.scheduledAffected)}
                      </span>
                    </>
                  ) : null}
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (pendingDisconnect) disconnect(pendingDisconnect);
                setPendingDisconnect(null);
              }}
            >
              {a.disconnect}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{a.removeTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? (
                <>
                  {rich(a.removeBody, {
                    handle: <span className="font-medium">@{pendingDelete.handle.replace(/^@/, "")}</span>,
                  })}
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  void dispatch({ type: "account.delete", id: pendingDelete.id }).then((ok) => {
                    if (ok) toast(a.removed);
                  });
                }
                setPendingDelete(null);
              }}
            >
              {t.common.remove}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
