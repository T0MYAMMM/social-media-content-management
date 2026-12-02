"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { Loader2, LogOut, Monitor, MonitorCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { useNow } from "@/hooks/use-now";
import { SettingsHeader } from "./settings-parts";

/** Devices & sessions: where you're signed in, with sign-out for each. */
export function SessionsSection() {
  const sessions = useQuery(api.account.sessions);
  const revokeSession = useMutation(api.account.revokeSession);
  const revokeOthers = useMutation(api.account.revokeOtherSessions);
  const { signOut } = useAuthActions();
  const { t, f } = useI18n();
  const s = t.settingsArea.sessions;
  const now = useNow(60_000);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [confirmOthers, setConfirmOthers] = React.useState(false);
  const others = sessions?.filter((x) => !x.current) ?? [];

  const signOutOne = async (id: Id<"authSessions">) => {
    setBusy(id);
    try {
      await revokeSession({ sessionId: id });
      toast.success(s.signedOutOne);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  const signOutOthers = async () => {
    setBusy("others");
    try {
      const res = await revokeOthers({});
      toast.success(f.plural(res.revoked, s.signedOutOthers));
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  const day = (ts: number) => f.date(ts);
  const when = (ts: number) => f.dateTime(ts, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <section>
      <SettingsHeader
        title={s.title}
        description={s.description}
        actions={
          others.length > 0 ? (
            <Button variant="outline" onClick={() => setConfirmOthers(true)} disabled={busy !== null}>
              {busy === "others" ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />}
              {s.signOutOthers}
            </Button>
          ) : null
        }
      />

      <Card className="gap-0 py-0">
        {sessions === undefined ? (
          <p role="status" className="flex items-center gap-2 px-5 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t.common.loading}
          </p>
        ) : (
          <ul className="divide-y">
            {sessions.map((session) => {
              const Icon = session.current ? MonitorCheck : Monitor;
              return (
                <li key={session._id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Icon
                      className={session.current ? "mt-0.5 size-5 shrink-0 text-accent-ink" : "mt-0.5 size-5 shrink-0 text-muted-foreground"}
                      aria-hidden
                    />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium">
                        {session.current ? s.thisDevice : fmt(s.otherSession, { date: when(session.createdAt) })}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {session.current ? `${fmt(s.started, { date: when(session.createdAt) })} · ` : ""}
                        {fmt(s.lastActive, { when: f.relative(session.lastActiveAt, now) })}
                        {" · "}
                        {fmt(s.expires, { date: day(session.expiresAt) })}
                      </p>
                    </div>
                  </div>
                  {session.current ? (
                    <Button variant="ghost" className="self-start sm:self-auto" onClick={() => void signOut()}>
                      <LogOut aria-hidden />
                      {s.signOut}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      className="self-start sm:self-auto"
                      disabled={busy !== null}
                      aria-label={fmt(s.signOutSession, { date: when(session.createdAt) })}
                      onClick={() => void signOutOne(session._id)}
                    >
                      {busy === session._id ? <Loader2 className="animate-spin" aria-hidden /> : null}
                      {s.signOut}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="mt-3 space-y-1 text-sm text-muted-foreground">
        {sessions !== undefined && others.length === 0 ? <p>{s.onlyHere}</p> : null}
        <p>{s.note}</p>
      </div>

      <AlertDialog open={confirmOthers} onOpenChange={setConfirmOthers}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{s.signOutOthersTitle}</AlertDialogTitle>
            <AlertDialogDescription>{s.signOutOthersBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void signOutOthers()}>{s.signOutOthers}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
