"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { Loader2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Role } from "@/convex/lib/roles";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useMe } from "@/hooks/use-me";
import { useI18n } from "@/lib/i18n/provider";
import { InviteDialog } from "./invite-dialog";
import { InvitesList } from "./invites-list";
import { MembersTable } from "./members-table";
import { RoleGuide } from "./role-guide";
import { SettingsHeader } from "./settings-parts";

function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 px-5 py-6 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </p>
  );
}

/** Users & roles: members, invites and what each role can do. Admin+. */
export function UsersSection() {
  const me = useMe();
  const members = useQuery(api.members.list);
  const invites = useQuery(api.invites.list);
  const { t, f } = useI18n();
  const u = t.settingsArea.users;

  const counts = React.useMemo(() => {
    if (!members) return null;
    const out: Partial<Record<Role, number>> = {};
    for (const m of members) out[m.role] = (out[m.role] ?? 0) + 1;
    return out;
  }, [members]);

  if (!me) return null;
  const inviteRoles = me.capabilities.inviteRoles;

  return (
    <section className="space-y-8">
      <SettingsHeader
        title={u.title}
        description={u.description}
        actions={inviteRoles.length > 0 ? <InviteDialog roles={inviteRoles} /> : null}
      />

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4 [.border-b]:pb-4">
          <CardTitle className="text-base">{u.members}</CardTitle>
          {members ? <CardDescription>{f.plural(members.length, u.memberCount)}</CardDescription> : null}
        </CardHeader>
        {members === undefined ? <Loading label={t.common.loading} /> : <MembersTable members={members} me={me} />}
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4 [.border-b]:pb-4">
          <CardTitle className="text-base">{u.invites}</CardTitle>
          <CardDescription>{u.invitesDescription}</CardDescription>
        </CardHeader>
        {invites === undefined ? (
          <Loading label={u.invitesLoading} />
        ) : (
          <InvitesList invites={invites} revokable={inviteRoles} />
        )}
      </Card>

      <RoleGuide counts={counts} />
    </section>
  );
}
