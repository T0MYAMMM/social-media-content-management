"use client";

import * as React from "react";
import { Mail, MoreHorizontal, Plus, Shield, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLES } from "./seed";
import { useUsersBindings } from "./bindings";
import { BlockHeader } from "../../ui/block-header";
import { EmptyState } from "../../ui/empty-state";
import type { RoleId, UserRow } from "./types";
import { fmt } from "@/lib/i18n/format";
import { useI18n, useT } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";

/** Real admin-panel "User management" block. BS-canary pattern +
 *  CB-wave adapter pattern: data IO routed through useUsersBindings()
 *  so the view doesn't know whether data came from SEED, Convex, REST,
 *  or a mock. Demo iframe needs no Provider — the hook falls back to
 *  the default (in-memory) bindings. An ejected app wraps the dispatcher
 *  with <UsersBindingsProvider value={...}> to plug in real Convex. */
export function UsersBlockView() {
  const { users, changeRole, revoke } = useUsersBindings();

  const activeCount = users.filter((u) => u.status === "active").length;
  const pendingCount = users.filter((u) => u.status === "pending").length;
  const t = useT();
  const c = t.adminBlocks.users;

  return (
    <div className="space-y-6 p-6">
      <BlockHeader
        title={c.title}
        meta={fmt(c.meta, { active: activeCount, pending: pendingCount, total: users.length })}
        actions={
          <Button size="sm" className="gap-1.5">
            <UserPlus className="size-3.5" />
            {c.invite}
          </Button>
        }
      />

      <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r) => (
          <div key={r.id} className="rounded-lg border bg-card p-3">
            <div className="flex items-center gap-2">
              <Shield className="size-3.5 text-muted-foreground" />
              <Badge variant="outline" className={"text-xs uppercase " + r.badgeClass}>
                {c.roles[r.id].label}
              </Badge>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {users.filter((u) => u.role === r.id).length}
              </span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{c.roles[r.id].description}</p>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {c.roles[r.id].caps.map((cap) => (
                <li key={cap} className="flex items-start gap-1.5">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground/40" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-2">
          <h2 className="text-sm font-semibold">{c.members}</h2>
          <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
            <Plus className="size-3" />
            {c.addManually}
          </Button>
        </div>
        <div className="divide-y">
          {users.length === 0 ? (
            <div className="p-2">
              <EmptyState icon={UserPlus} label={c.noMembers} hint={c.noMembersHint} />
            </div>
          ) : (
            users.map((u: UserRow) => (
              <UserRow
                key={u.id}
                user={u}
                onChangeRole={(role) => changeRole(u.id, role)}
                onRevoke={() => revoke(u.id)}
              />
            ))
          )}
        </div>
      </section>

      <p className="text-xs text-muted-foreground">
        {rich(t.adminBlocks.demoNote, {
          slice: <code className="rounded bg-muted px-1 py-0.5 text-xs">rbac-roles</code>,
        })}
      </p>
    </div>
  );
}

function UserRow({
  user,
  onChangeRole,
  onRevoke,
}: {
  user: UserRow;
  onChangeRole: (role: RoleId) => void;
  onRevoke: () => void;
}) {
  const role = ROLES.find((r) => r.id === user.role);
  const { t, f } = useI18n();
  const c = t.adminBlocks.users;
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
        {user.initials}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{user.name}</p>
        <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
          <Mail className="size-3" /> {user.email}
        </p>
      </div>
      {user.status !== "active" && (
        <Badge variant="outline" className="text-xs">
          {c.statuses[user.status as keyof typeof c.statuses] ?? user.status}
        </Badge>
      )}
      {role && (
        <Badge variant="outline" className={"text-xs uppercase " + role.badgeClass}>
          {c.roles[role.id].label}
        </Badge>
      )}
      <p className="hidden font-mono text-xs text-muted-foreground sm:block">
        {f.date(new Date(user.lastActive))}
      </p>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-7" aria-label={fmt(c.actionsFor, { name: user.name })}>
            <MoreHorizontal className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel className="text-xs uppercase">{c.changeRole}</DropdownMenuLabel>
          {ROLES.map((r) => (
            <DropdownMenuItem
              key={r.id}
              onClick={() => onChangeRole(r.id)}
              disabled={r.id === user.role}
            >
              <span className={"size-1.5 rounded-full " + r.badgeClass.split(" ")[0]} />
              {c.roles[r.id].label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onRevoke} className="text-destructive">
            {c.revoke}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
