import { AlertTriangle, CalendarClock, CheckCircle2, Layers, Lightbulb, Loader2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { Stage } from "@/components/templates/personal-brand/shared/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { stageLabel, stageTint } from "./shared";

const ICONS: Record<Stage, LucideIcon> = {
  ideation: Lightbulb,
  production: Layers,
  scheduled: CalendarClock,
  publishing: Loader2,
  published: CheckCircle2,
  failed: AlertTriangle,
};

/** Status chip for a content item's stage (draft / scheduled / publishing / published / failed). */
export function StatusChip({ stage, className }: { stage: Stage; className?: string }) {
  const Icon = ICONS[stage];
  return (
    <Badge variant="outline" className={cn("gap-1 font-normal", stageTint[stage], className)}>
      <Icon className={cn("size-3", stage === "publishing" && "animate-spin")} />
      {stageLabel(stage)}
    </Badge>
  );
}
