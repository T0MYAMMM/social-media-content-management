"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Crown, Loader2, MoreHorizontal, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { canRemoveMember, type AssignableRole } from "@/convex/lib/roles";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import type { Me } from "@/hooks/use-me";
import { useNow } from "@/hooks/use-now";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { RoleBadge } from "./role-badge";

export type Member = FunctionReturnType<typeof api.members.list>[number];

type Pending = { kind: "remove" | "transfer"; member: Member } | null;

const label = (m: Member) => m.name || m.email || "?";

/** Workspace members with role changes, removal and ownership transfer. */
export function MembersTable({ members, me }: { members: Member[]; me: Me }) {
  const { t, f } = useI18n();
  const u = t.settingsArea.users;
  const now = useNow(60_000);
  const setRole = useMutation(api.members.setRole);
  const remove = useMutation(api.members.remove);
  const transfer = useMutation(api.members.transferOwnership);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState<Pending>(null);

  const run = async (id: string, work: () => Promise<unknown>, success: string) => {
    setBusy(id);
    try {
      await work();
      toast.success(success);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  const changeRole = (m: Member, role: AssignableRole) =>
    run(m._id, () => setRole({ userId: m._id, role }), fmt(u.roleChanged, { name: label(m), role: t.roles[role] }));

  const confirm = () => {
    if (!pending) return;
    const { kind, member } = pending;
    setPending(null);
    if (kind === "remove") {
      void run(member._id, () => remove({ userId: member._id }), fmt(u.removed, { name: label(member) }));
    } else {
      void run(member._id, () => transfer({ userId: member._id }), fmt(u.transferred, { name: label(member) }));
    }
  };

  const active = (ts: number | null) => (ts === null ? u.notYet : f.relative(ts, now));

  return (
    <>
      <Table aria-label={u.tableLabel}>
        <TableHeader>
          <TableRow>
            <TableHead className="w-full pl-5">{u.member}</TableHead>
            <TableHead className="hidden sm:table-cell">{u.role}</TableHead>
            <TableHead className="hidden md:table-cell">{u.joined}</TableHead>
            <TableHead className="hidden md:table-cell">{u.lastActive}</TableHead>
            <TableHead className="w-14 pr-5">
              <span className="sr-only">{t.common.actions}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((m) => {
            const manageable = canRemoveMember({ actor: me.role, target: m.role, isSelf: m.isMe }).ok;
            const canTransfer = me.capabilities.transferOwnership && !m.isMe;
            const roleOptions = me.capabilities.inviteRoles;
            const isBusy = busy === m._id;
            const roleControl = manageable ? (
              <Select value={m.role} disabled={isBusy} onValueChange={(v) => void changeRole(m, v as AssignableRole)}>
                <SelectTrigger className="w-32" aria-label={fmt(u.roleFor, { name: label(m) })}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roleOptions.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t.roles[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <RoleBadge role={m.role} />
            );
            return (
              <TableRow key={m._id}>
                <TableCell className="w-full max-w-0 py-3 pl-5 whitespace-normal">
                  <div className="flex min-w-0 items-start gap-3 sm:items-center">
                    <span
                      aria-hidden
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-accent-ink"
                    >
                      {m.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="flex min-w-0 items-center gap-2 font-medium">
                        <span className="truncate">{label(m)}</span>
                        {m.isMe ? (
                          <Badge variant="outline" className="shrink-0">
                            {u.you}
                          </Badge>
                        ) : null}
                      </p>
                      {m.email && m.name ? <p className="truncate text-muted-foreground">{m.email}</p> : null}
                      <div className="mt-2 sm:hidden">{roleControl}</div>
                      <p className="mt-1.5 text-xs text-muted-foreground md:hidden">
                        {fmt(u.joinedLine, { date: f.date(m.joinedAt) })}
                        {" · "}
                        {m.lastActiveAt === null ? u.notYet : fmt(u.activeLine, { when: active(m.lastActiveAt) })}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden py-3 sm:table-cell">
                  {roleControl}
                </TableCell>
                <TableCell className="hidden py-3 pr-6 text-muted-foreground md:table-cell">{f.date(m.joinedAt)}</TableCell>
                <TableCell className="hidden py-3 text-muted-foreground md:table-cell">{active(m.lastActiveAt)}</TableCell>
                <TableCell className="py-3 pr-5 text-right">
                  {isBusy ? (
                    <Loader2 className="ml-auto size-4 animate-spin text-muted-foreground" aria-label={t.common.loading} />
                  ) : manageable || canTransfer ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={fmt(u.actionsFor, { name: label(m) })}>
                          <MoreHorizontal aria-hidden />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {canTransfer ? (
                          <DropdownMenuItem onSelect={() => setPending({ kind: "transfer", member: m })}>
                            <Crown aria-hidden />
                            {u.makeOwner}
                          </DropdownMenuItem>
                        ) : null}
                        {canTransfer && manageable ? <DropdownMenuSeparator /> : null}
                        {manageable ? (
                          <DropdownMenuItem variant="destructive" onSelect={() => setPending({ kind: "remove", member: m })}>
                            <UserMinus aria-hidden />
                            {u.remove}
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          {pending ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {fmt(pending.kind === "remove" ? u.removeTitle : u.transferTitle, { name: label(pending.member) })}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {fmt(pending.kind === "remove" ? u.removeBody : u.transferBody, { name: label(pending.member) })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
                <AlertDialogAction
                  className={pending.kind === "remove" ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
                  onClick={confirm}
                >
                  {pending.kind === "remove" ? u.remove : u.makeOwner}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
