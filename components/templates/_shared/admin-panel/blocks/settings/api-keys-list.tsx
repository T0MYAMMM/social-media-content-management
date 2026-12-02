"use client";

import * as React from "react";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SCOPE_META, SEED_KEYS } from "./seed";
import type { ApiKey } from "./types";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";

export function ApiKeysList() {
  const [keys, setKeys] = React.useState<ApiKey[]>(SEED_KEYS);
  const { t, f } = useI18n();
  const c = t.adminBlocks.settings;
  const scopeLabel = (s: ApiKey["scope"]) => (s === "read-write" ? c.scopes.readWrite : c.scopes[s]);
  function remove(id: string) {
    setKeys((prev) => prev.filter((k) => k.id !== id));
  }
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {f.plural(keys.length, c.keyCount)}
        </p>
        <Button size="sm" className="h-7 gap-1.5 text-xs">
          <Plus className="size-3" />
          {c.createKey}
        </Button>
      </div>
      <div className="divide-y rounded-lg border bg-card">
        {keys.length === 0 ? (
          <p className="p-6 text-center text-xs text-muted-foreground">{c.noKeys}</p>
        ) : (
          keys.map((k) => (
            <div key={k.id} className="flex items-center gap-3 px-3 py-2">
              <KeyRound className="size-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-xs font-medium">{k.label}</p>
                  <Badge
                    variant="outline"
                    className={"text-xs uppercase " + SCOPE_META[k.scope].tone}
                  >
                    {scopeLabel(k.scope)}
                  </Badge>
                </div>
                <p className="font-mono text-xs text-muted-foreground">
                  {rich(c.keyLine, {
                    tail: k.tail,
                    created: <time dateTime={k.createdAt}>{f.date(new Date(k.createdAt))}</time>,
                    used: k.lastUsedAt ? (
                      <time dateTime={k.lastUsedAt}>{f.relative(new Date(k.lastUsedAt).getTime())}</time>
                    ) : (
                      c.never
                    ),
                  })}
                </p>
              </div>
              <Button variant="ghost" size="icon" className="size-7" aria-label={fmt(c.copyKey, { name: k.label })} title={c.copy}>
                <Copy className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-destructive"
                aria-label={fmt(c.revokeKey, { name: k.label })}
                title={c.revoke}
                onClick={() => remove(k.id)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

