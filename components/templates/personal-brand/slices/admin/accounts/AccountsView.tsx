"use client";

import * as React from "react";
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
} from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { tokenStatus, type TokenStatus } from "@/convex/lib/accountTokens";
import { useMetaConnect } from "@/components/templates/_shared/hooks/use-meta-connect";

import {
  useAccounts,
  useStore,
  rel,
  nid,
} from "@/components/templates/personal-brand/shared/store";
import type { SocialAccount, Platform } from "@/components/templates/personal-brand/shared/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/shared/page-title";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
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

const platformMeta: Record<Platform, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  instagram: { label: "Instagram", icon: Instagram },
  threads: { label: "Threads", icon: AtSign },
};

function initials(name: string): string {
  const clean = name.replace(/^@/, "").replace(/[._-]+/g, " ").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

const fmtCount = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`;

/* -------------------------------------------------------------------------- */
/* Account card                                                               */
/* -------------------------------------------------------------------------- */

const fmtExpiry = (ts: number) =>
  new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function ConnectionBadge({ status, expiresAt, now }: { status: TokenStatus; expiresAt?: number; now: number }) {
  switch (status) {
    case "active":
      return (
        <Badge variant="outline" className="gap-1 border-transparent bg-success-tint font-normal text-success-ink">
          <CheckCircle2 className="size-3" />
          Connected
        </Badge>
      );
    case "expiring": {
      const days = Math.max(1, Math.ceil(((expiresAt ?? 0) - now) / 86_400_000));
      return (
        <Badge variant="outline" className="gap-1 border-transparent bg-warning-tint font-normal text-warning-ink">
          <AlertTriangle className="size-3" />
          Expires in {days} {days === 1 ? "day" : "days"}
        </Badge>
      );
    }
    case "expired":
      return (
        <Badge variant="outline" className="gap-1 border-transparent bg-danger-tint font-normal text-danger-ink">
          <AlertTriangle className="size-3" />
          Token expired
        </Badge>
      );
    case "no_token":
      return (
        <Badge variant="secondary" className="font-normal">
          Not authorised
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="font-normal">
          Disconnected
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
}: {
  account: SocialAccount;
  onConnect: () => void;
  onDisconnect: () => void;
  onSync: () => void;
  onDelete: () => void;
  busy: "connect" | "sync" | null;
}) {
  const { label, icon: Icon } = platformMeta[account.platform];
  const [now] = React.useState(() => Date.now());
  const status = tokenStatus(
    { connected: account.connected, hasToken: !!account.hasToken, tokenExpiresAt: account.tokenExpiresAt },
    now,
  );
  const live = status === "active" || status === "expiring";
  return (
    <div className="rounded-lg border border-border/60 bg-card p-4 transition hover:border-border">
      <div className="flex items-start gap-3">
        <Avatar className="size-11 shrink-0">
          {account.avatarUrl ? <AvatarImage src={account.avatarUrl} alt={account.displayName} /> : null}
          <AvatarFallback>{initials(account.displayName || account.handle)}</AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-semibold">{account.displayName}</span>
            <Badge variant="outline" className="gap-1 font-normal">
              <Icon className="size-3" />
              {label}
            </Badge>
            <ConnectionBadge status={status} expiresAt={account.tokenExpiresAt} now={now} />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">@{account.handle.replace(/^@/, "")}</p>

          <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" />
              <span className="font-medium text-foreground">{fmtCount(account.followers)}</span> followers
            </span>
            <span>
              <span className="font-medium text-foreground">{fmtCount(account.following)}</span> following
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {account.lastSyncedAt ? `Synced ${rel(account.lastSyncedAt)}` : "Never synced"}
            {account.tokenExpiresAt && live ? ` · Access valid until ${fmtExpiry(account.tokenExpiresAt)}` : ""}
          </p>
          {status === "no_token" && (
            <p className="mt-1 text-xs text-muted-foreground">
              Connect with {account.platform === "instagram" ? "Meta" : "Threads"} to enable syncing and publishing.
            </p>
          )}
          {status === "expired" && (
            <p className="mt-1 text-xs text-destructive">Scheduled posts will fail until you reconnect.</p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant={live ? "ghost" : "default"}
            size="sm"
            className="gap-1.5 text-xs"
            disabled={busy !== null}
            onClick={onConnect}
          >
            {busy === "connect" ? <Loader2 className="size-3.5 animate-spin" /> : <Link2 className="size-3.5" />}
            {live ? "Reconnect" : status === "disconnected" ? "Connect" : "Authorise"}
          </Button>
          {account.connected && (
            <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={onDisconnect}>
              <Unlink className="size-3.5" />
              Disconnect
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs"
            disabled={busy !== null || status === "disconnected" || status === "expired"}
            onClick={onSync}
          >
            <RefreshCw className={cn("size-3.5", busy === "sync" && "animate-spin")} />
            Sync now
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-danger-text"
            onClick={onDelete}
            aria-label={`Remove @${account.handle.replace(/^@/, "")}`}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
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

  const reset = () => {
    setHandleError(null);
    setHandle("");
    setDisplayName("");
    setPlatform("instagram");
  };

  const submit = () => {
    const h = handle.trim().replace(/^@/, "");
    if (!h) {
      setHandleError("Enter a handle, for example yourhandle.");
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
    toast.success(`Added @${h}`);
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
          Add account
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add an account</DialogTitle>
          <DialogDescription>
            Add a profile to track. Connect it live later via Meta OAuth in Integrations.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="add-platform">Platform</Label>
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
            <Label htmlFor="add-handle">Handle</Label>
            <Input
              id="add-handle"
              value={handle}
              onChange={(e) => {
                setHandle(e.target.value);
                if (handleError) setHandleError(null);
              }}
              placeholder="yourhandle"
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
            <Label htmlFor="add-name">Display name</Label>
            <Input
              id="add-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your Name"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpenDlg(false)}>
            Cancel
          </Button>
          <Button className="bg-brand text-brand-foreground hover:bg-brand/90" onClick={submit}>
            Add account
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

  const disconnect = (a: SocialAccount) => {
    void dispatch({ type: "account.setConnected", id: a.id, connected: false }).then((ok) => {
      if (ok) toast(`Disconnected @${a.handle.replace(/^@/, "")}`);
    });
  };

  // Start OAuth: the callback route (app/dashboard/admin/oauth/callback) finishes it.
  const connect = async (a: SocialAccount) => {
    setBusy({ id: a.id, kind: "connect" });
    try {
      await startConnect(a.platform, a.id);
    } finally {
      setBusy(null);
    }
  };

  const sync = async (a: SocialAccount) => {
    setBusy({ id: a.id, kind: "sync" });
    try {
      const accountId = a.id as Id<"socialAccounts">;
      const res =
        a.platform === "instagram" ? await syncInstagram({ accountId }) : await syncThreads({ accountId });
      if (res.ok) toast.success(`Synced @${a.handle.replace(/^@/, "")}. Analytics updated.`);
      else toast.error(res.notice);
    } catch {
      toast.error("Sync failed. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="reveal space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <PageTitle>Accounts</PageTitle>
          <p className="text-sm text-muted-foreground">
            Connect and manage your Instagram and Threads profiles.
          </p>
        </div>
        <AddAccountDialog onAdd={(a) => dispatch({ type: "account.upsert", account: a })} />
      </div>

      {/* Explainer */}
      <Card className="border-border/60 bg-accent/30">
        <CardContent className="flex items-start gap-3 py-4">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
          <div className="space-y-1">
            <p className="text-sm font-medium">Connect an account to publish and sync</p>
            <p className="text-xs text-muted-foreground">
              Add the profile, then press <span className="font-medium text-foreground">Connect</span> to authorise
              Cadence through Meta (Instagram) or Threads. Once connected, scheduled content is published
              automatically and <span className="font-medium text-foreground">Sync now</span> pulls analytics. The app
              keys are set on the Convex deployment (see{" "}
              <span className="font-medium text-foreground">Admin Panel → Integrations</span>).
            </p>
          </div>
        </CardContent>
      </Card>

      {accounts.length === 0 ? (
        <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/60 bg-card/50 py-12 text-center">
          <Plug className="size-8 text-muted-foreground/60" />
          <div className="space-y-1">
            <p className="text-sm font-medium">No accounts yet</p>
            <p className="text-xs text-muted-foreground">Add your first Instagram or Threads profile to get started.</p>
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
                    No {label} accounts yet.
                  </p>
                ) : (
                  <div className={cn("grid gap-3", "sm:grid-cols-2")}>
                    {rows.map((a) => (
                      <AccountCard
                        key={a.id}
                        account={a}
                        busy={busy?.id === a.id ? busy.kind : null}
                        onConnect={() => void connect(a)}
                        onDisconnect={() => setPendingDisconnect(a)}
                        onSync={() => void sync(a)}
                        onDelete={() => setPendingDelete(a)}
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
            <AlertDialogTitle>Disconnect this account?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDisconnect ? (
                <>
                  This removes the stored access token for{" "}
                  <span className="font-medium">@{pendingDisconnect.handle.replace(/^@/, "")}</span> (
                  {platformMeta[pendingDisconnect.platform].label}). Scheduled posts for{" "}
                  {platformMeta[pendingDisconnect.platform].label} will fail until you reconnect.
                  {scheduled && scheduled.count > 0 ? (
                    <>
                      {" "}
                      <span className="font-medium text-foreground">
                        {scheduled.count}
                        {scheduled.capped ? "+" : ""} scheduled{" "}
                        {scheduled.count === 1 && !scheduled.capped ? "post is" : "posts are"} affected.
                      </span>
                    </>
                  ) : null}
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (pendingDisconnect) disconnect(pendingDisconnect);
                setPendingDisconnect(null);
              }}
            >
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this account?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? (
                <>
                  This removes <span className="font-medium">@{pendingDelete.handle.replace(/^@/, "")}</span> from your
                  workspace. This can&apos;t be undone.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  void dispatch({ type: "account.delete", id: pendingDelete.id }).then((ok) => {
                    if (ok) toast("Account removed");
                  });
                }
                setPendingDelete(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
