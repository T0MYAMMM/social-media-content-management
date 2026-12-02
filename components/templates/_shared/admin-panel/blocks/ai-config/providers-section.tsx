"use client";

import * as React from "react";
import { useAction } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { CircleCheck, CircleDashed, Loader2, RefreshCw, Terminal } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/shared/copy-button";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";
import { cn } from "@/lib/utils";
import { TONES } from "../../ui/tones";

export type ProviderReport = FunctionReturnType<typeof api.aiConfig.providers>;
type Provider = ProviderReport["providers"][number];

const SET_COMMAND = "npx convex env set";

/**
 * Which AI keys the deployment has. `aiConfig:providers` is an action (it reads
 * env var presence, never values), so it runs on mount and on "Check again".
 */
export function useProviderReport() {
  const check = useAction(api.aiConfig.providers);
  const t = useT();
  const [report, setReport] = React.useState<ProviderReport | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [checking, setChecking] = React.useState(true);

  const fetchReport = React.useCallback(
    () =>
      check({})
        .then((r) => {
          setReport(r);
          setError(null);
        })
        .catch((e: unknown) => setError(errorMessage(e, t)))
        .finally(() => setChecking(false)),
    [check, t],
  );

  // Once on mount (`checking` starts true); "Check again" runs it on demand.
  const started = React.useRef(false);
  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    void fetchReport();
  }, [fetchReport]);

  const recheck = () => {
    setChecking(true);
    void fetchReport();
  };

  return { report, error, checking, recheck };
}

export function ProvidersSection({
  report,
  error,
  checking,
  onRecheck,
}: {
  report: ProviderReport | null;
  error: string | null;
  checking: boolean;
  onRecheck: () => void;
}) {
  const t = useT();
  const c = t.adminBlocks.aiConfig.providers;
  const embedding = report?.providers.find((p) => p.id === report.embeddingProvider) ?? null;
  const anthropic = report?.providers.find((p) => p.id === "anthropic") ?? null;

  return (
    <section aria-labelledby="ai-providers" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl space-y-1">
          <h2 id="ai-providers" className="text-lg font-semibold">
            {c.title}
          </h2>
          <p className="text-sm text-muted-foreground">{c.intro}</p>
        </div>
        <Button variant="outline" onClick={onRecheck} disabled={checking}>
          {checking ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
          {c.recheck}
        </Button>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>
            {c.loadFailed} {error}
          </AlertDescription>
        </Alert>
      ) : null}

      {report === null && !error ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {c.checking}
        </p>
      ) : null}

      {report ? (
        <>
          <ul className="grid gap-3 md:grid-cols-3" aria-busy={checking}>
            {report.providers.map((p) => (
              <li key={p.id} className="flex">
                <ProviderCard provider={p} />
              </li>
            ))}
          </ul>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {anthropic && !anthropic.configured ? (
              <li className={TONES.danger.text}>{fmt(c.generationMissing, { name: anthropic.envVars[0] })}</li>
            ) : null}
            <li>{embedding ? fmt(c.retrievalUses, { provider: embedding.label }) : c.retrievalNone}</li>
            <li>{c.bothSet}</li>
          </ul>
        </>
      ) : null}

      <HowToSet />
    </section>
  );
}

function ProviderCard({ provider: p }: { provider: Provider }) {
  const t = useT();
  const c = t.adminBlocks.aiConfig.providers;
  const StatusIcon = p.configured ? CircleCheck : CircleDashed;
  const showUse = p.purpose === "embeddings" && p.configured;

  return (
    <Card className="w-full gap-0 p-5">
      {/* Name on its own line so it never truncates; status sits underneath. */}
      <h3 className="text-base font-semibold break-words">{p.label}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{c.purposes[p.purpose]}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge variant="outline" className={cn("gap-1.5 py-1", p.configured ? TONES.success.badge : TONES.neutral.badge)}>
          <StatusIcon aria-hidden />
          {p.configured ? c.keySet : c.keyMissing}
        </Badge>
        {showUse ? (
          <Badge variant="outline" className={cn("py-1", p.active ? TONES.info.badge : TONES.neutral.badge)}>
            {p.active ? c.inUse : c.standby}
          </Badge>
        ) : null}
      </div>

      <dl className="mt-4 space-y-3 border-t pt-4 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">{c.model}</dt>
          <dd className="mt-0.5 break-words">
            {p.model ? <code className="font-mono text-xs">{p.model}</code> : c.modelFromSettings}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{c.envVar}</dt>
          {p.envVars.map((name) => (
            <dd key={name} className="-my-1 flex items-center justify-between gap-2">
              <code className="min-w-0 font-mono text-xs break-all">{name}</code>
              <CopyButton value={name} label={fmt(c.copyName, { name })} className="-mr-2 shrink-0" />
            </dd>
          ))}
        </div>
      </dl>
    </Card>
  );
}

function HowToSet() {
  const c = useT().adminBlocks.aiConfig.providers;
  const command = `${SET_COMMAND} ANTHROPIC_API_KEY <key>`;
  return (
    <div className="rounded-lg border bg-surface-2/60 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Terminal className="size-4 text-accent-ink" aria-hidden />
        {c.howTitle}
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-md border bg-card py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap">{command}</code>
        <CopyButton value={command} label={c.copyCommand} className="shrink-0" />
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {rich(c.howBody, {
          prod: <code className="font-mono text-xs text-foreground">--prod</code>,
          prefix: <code className="font-mono text-xs text-foreground">NEXT_PUBLIC_</code>,
        })}
      </p>
    </div>
  );
}
