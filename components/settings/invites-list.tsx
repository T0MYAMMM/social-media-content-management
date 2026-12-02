"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { AssignableRole } from "@/convex/lib/roles";
import { Badge } from "@/components/ui/badge";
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
import { TONES, type ToneKey } from "@/components/templates/_shared/admin-panel/ui/tones";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { RoleBadge } from "./role-badge";

type Invite = FunctionReturnType<typeof api.invites.list>[number];

const STATUS_TONE: Record<Invite["status"], ToneKey> = {
  pending: "warn",
  accepted: "success",
  revoked: "neutral",
  expired: "neutral",
};

/** Sent invites, pending first as the server orders them, with revoke for pending ones. */
export function InvitesList({ invites, revokable }: { invites: Invite[]; revokable: readonly AssignableRole[] }) {
  const { t, f } = useI18n();
  const u = t.settingsArea.users;
  const revoke = useMutation(api.invites.revoke);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState<Invite | null>(null);

  // The server names CLI-made invites "System" and deleted inviters "Removed member".
  const inviter = (name: string) =>
    name === "System" ? u.system : name === "Removed member" ? u.removedMember : name;

  const statusLine = (i: Invite) => {
    if (i.status === "accepted" && i.acceptedAt) return fmt(u.acceptedOn, { date: f.date(i.acceptedAt) });
    if (i.status === "revoked" && i.revokedAt) return fmt(u.revokedOn, { date: f.date(i.revokedAt) });
    if (i.status === "expired") return fmt(u.expiredOn, { date: f.date(i.expiresAt) });
    return fmt(u.expiresOn, { date: f.date(i.expiresAt) });
  };

  const confirmRevoke = async () => {
    if (!pending) return;
    const id = pending._id;
    setPending(null);
    setBusy(id);
    try {
      await revoke({ inviteId: id });
      toast.success(u.revoked);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  if (invites.length === 0) {
    return <p className="px-5 py-6 text-sm text-muted-foreground">{u.noInvites}</p>;
  }

  return (
    <>
      <ul className="divide-y">
        {invites.map((i) => (
          <li key={i._id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <Mail className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium">{i.email}</span>
                  <RoleBadge role={i.role} />
                  <Badge variant="outline" className={TONES[STATUS_TONE[i.status]].badge}>
                    {u.inviteStatus[i.status]}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {fmt(u.invitedBy, { name: inviter(i.invitedBy), date: f.date(i.createdAt) })}
                  {" · "}
                  {statusLine(i)}
                </p>
              </div>
            </div>
            {i.status === "pending" && revokable.includes(i.role) ? (
              <Button
                variant="outline"
                className="self-start sm:self-auto"
                disabled={busy !== null}
                aria-label={fmt(u.revokeFor, { email: i.email })}
                onClick={() => setPending(i)}
              >
                {busy === i._id ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {u.revoke}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{fmt(u.revokeTitle, { email: pending?.email ?? "" })}</AlertDialogTitle>
            <AlertDialogDescription>{u.revokeBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => void confirmRevoke()}
            >
              {u.revoke}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
