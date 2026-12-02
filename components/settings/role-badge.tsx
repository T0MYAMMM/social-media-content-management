import { Crown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Role } from "@/convex/lib/roles";
import { useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

/** A member's role as a label. The owner gets the accent and a crown. */
export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const t = useT();
  if (role === "owner") {
    return (
      <Badge variant="outline" className={cn("gap-1 border-primary bg-surface-2 font-medium text-accent-ink", className)}>
        <Crown aria-hidden />
        {t.roles.owner}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className={cn("font-medium", className)}>
      {t.roles[role]}
    </Badge>
  );
}
