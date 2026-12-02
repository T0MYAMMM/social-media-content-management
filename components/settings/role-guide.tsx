import type { Role } from "@/convex/lib/roles";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/provider";
import { RoleBadge } from "./role-badge";

/** Highest first: each role includes everything below it (convex/lib/roles.ts). */
const LADDER: Role[] = ["owner", "admin", "editor", "viewer"];

/** The four roles in plain words, with how many members hold each. */
export function RoleGuide({ counts }: { counts: Partial<Record<Role, number>> | null }) {
  const { t, f } = useI18n();
  const u = t.settingsArea.users;
  return (
    <section aria-labelledby="role-guide-title" className="space-y-3">
      <div className="space-y-1">
        <h3 id="role-guide-title" className="text-base font-semibold">
          {u.guide.title}
        </h3>
        <p className="text-sm text-muted-foreground">{u.guide.description}</p>
      </div>
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {LADDER.map((role) => (
            <li key={role} className="grid gap-2 px-5 py-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
              <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-1.5">
                <RoleBadge role={role} />
                {counts ? (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {f.plural(counts[role] ?? 0, u.memberCount)}
                  </span>
                ) : null}
              </div>
              <p className="text-sm leading-6">{u.guide[role]}</p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
