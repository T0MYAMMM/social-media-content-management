"use client";

import * as React from "react";
import { useAction } from "convex/react";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { QuotaResult } from "@/convex/features/integrations/quota";
import type { Platform } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { platformMeta } from "../pipeline/shared";
import { quotaLevel } from "./quotaLevel";

// Moving between drafts remounts the panel; keep an answer for a minute so
// that does not call Meta every time.
const CACHE_MS = 60_000;
const cache = new Map<Platform, { at: number; result: QuotaResult }>();

/** Call after a publish attempt, so the next read asks Meta again. */
export const forgetQuotas = () => cache.clear();

/**
 * Posts used out of what the platform allows. It only informs: publishing works
 * the same when it cannot be read. Change `refresh` to read it again.
 */
export function QuotaMeter({ platform, refresh }: { platform: Platform; refresh: number }) {
  const { t, f } = useI18n();
  const q = t.publish.quota;
  const load = useAction(api.features.integrations.quota.publishQuota);
  const [state, setState] = React.useState<{ platform: Platform; result: QuotaResult } | null>(null);
  const [retries, setRetries] = React.useState(0);

  React.useEffect(() => {
    let current = true;
    const cached = cache.get(platform);
    const fresh = cached && Date.now() - cached.at < CACHE_MS ? cached.result : null;
    const pending = fresh
      ? Promise.resolve(fresh)
      : load({ platform }).catch((): QuotaResult => ({ ok: false, reason: "unavailable" }));
    void pending.then((result) => {
      if (!fresh && result.ok) cache.set(platform, { at: Date.now(), result });
      if (current) setState({ platform, result });
    });
    return () => {
      current = false;
    };
  }, [platform, refresh, retries, load]);

  const result = state?.platform === platform ? state.result : null;
  if (!result) return <Skeleton className="h-8 w-full max-w-xs" aria-label={t.common.loading} />;
  if (!result.ok) {
    if (result.reason === "not_connected") return null;
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <p>{q.unavailable}</p>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setState(null);
            setRetries((n) => n + 1);
          }}
        >
          <RotateCcw />
          {t.publish.retry}
        </Button>
      </div>
    );
  }

  const { used, total, durationSec } = result.quota;
  const level = quotaLevel(used, total);
  const vars = { platform: platformMeta(platform).label, hours: f.number(Math.round(durationSec / 3600)) };
  return (
    <div className="max-w-xs space-y-1.5 text-xs">
      <p className="tabular-nums text-muted-foreground">
        {fmt(q.used, { used: f.number(used), total: f.number(total), ...vars })}
      </p>
      {/* The sentence above says the same, so the bar is hidden from screen readers. */}
      <Progress
        aria-hidden
        value={Math.min(100, (used / total) * 100)}
        className={cn("h-1.5", level !== "ok" && "[&>[data-slot=progress-indicator]]:bg-warning-mark")}
      />
      {level !== "ok" && (
        <p className="flex items-start gap-1.5 text-warning-text">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          {fmt(level === "full" ? q.full : q.near, vars)}
        </p>
      )}
    </div>
  );
}
