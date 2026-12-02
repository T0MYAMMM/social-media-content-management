"use client";

import * as React from "react";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { INTEGRATIONS, INTEGRATION_STATUS_META } from "./seed";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";

type DetailKey = "slack" | "resend" | "stripe" | "vercel" | "github" | "doku";
type CategoryKey = "messaging" | "email" | "payments" | "deploy" | "vcs";

export function IntegrationGrid() {
  const c = useT().adminBlocks.settings;
  return (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {INTEGRATIONS.map((i) => {
        const meta = INTEGRATION_STATUS_META[i.status];
        const isConnected = i.status === "connected";
        const isError = i.status === "error";
        return (
          <div key={i.id} className="rounded-lg border bg-card p-3">
            <div className="flex items-center gap-2">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md border bg-muted text-xs font-bold uppercase">
                {i.label.slice(0, 2)}
              </div>
              <p className="truncate text-sm font-medium">{i.label}</p>
              <Badge
                variant="outline"
                className={"ml-auto text-xs uppercase " + meta.tone}
              >
                {c.integrationStatus[i.status]}
              </Badge>
            </div>
            <p className="mt-2 truncate text-xs text-muted-foreground">{c.details[i.id as DetailKey] ?? i.detail}</p>
            <p className="mt-0.5 text-xs uppercase text-muted-foreground">{c.categories[i.category as CategoryKey] ?? i.category}</p>
            <div className="mt-3 flex gap-1.5">
              <Button variant="outline" size="sm" className="h-7 flex-1 text-xs">
                {isConnected ? c.configure : isError ? c.reconnect : c.connect}
              </Button>
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="size-7"
                title={fmt(c.docs, { name: i.label })}
              >
                <a href={i.docsUrl} target="_blank" rel="noopener noreferrer" aria-label={fmt(c.docs, { name: i.label })}>
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
