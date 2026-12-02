"use client";

import * as React from "react";
import { ExternalLink, KeyRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STATUS_META } from "./seed";
import type { AiProvider } from "./types";
import { useI18n } from "@/lib/i18n/provider";

export function ProviderCard({
  provider,
  modelCount,
}: {
  provider: AiProvider;
  modelCount: number;
}) {
  const status = STATUS_META[provider.status];
  const { t, f } = useI18n();
  const c = t.adminBlocks.aiConfig;
  const statusLabel =
    provider.status === "connected"
      ? c.providerStatus.connected
      : provider.status === "missing-key"
        ? c.providerStatus.missingKey
        : c.providerStatus.rateLimited;
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex items-start gap-2">
        <div
          className={
            "flex size-7 shrink-0 items-center justify-center rounded-md border text-xs font-bold uppercase " +
            provider.tone
          }
        >
          {provider.label.slice(0, 2)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-medium">{provider.label}</p>
            <Badge
              variant="outline"
              className={"ml-auto text-xs uppercase " + status.tone}
            >
              {statusLabel}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {f.plural(modelCount, c.modelsAvailable)}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5">
        <KeyRound className="size-3 text-muted-foreground" />
        <span className="font-mono text-xs text-muted-foreground">
          {provider.keyTail ? `sk-…${provider.keyTail}` : c.keyNotSet}
        </span>
      </div>
      <div className="mt-3 flex gap-1.5">
        <Button variant="outline" size="sm" className="h-7 flex-1 text-xs">
          {provider.keyTail ? c.rotateKey : c.connect}
        </Button>
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="size-7"
          title={c.providerDocs}
        >
          <a href={provider.docsUrl} target="_blank" rel="noopener noreferrer" aria-label={c.providerDocs}>
            <ExternalLink className="size-3.5" />
          </a>
        </Button>
      </div>
    </div>
  );
}
