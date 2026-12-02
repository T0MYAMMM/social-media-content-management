"use client";

import * as React from "react";
import { Shield } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { ModerationRule } from "./types";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";

/** Dictionary key for each built-in moderation rule. */
const RULE_KEY: Record<string, "toxicity" | "piiRedact" | "offTopic" | "competitorMention" | "externalLinks"> = {
  toxicity: "toxicity",
  "pii-redact": "piiRedact",
  "off-topic": "offTopic",
  "competitor-mention": "competitorMention",
  "external-links": "externalLinks",
};

export function ModerationRowItem({
  rule,
  onToggle,
  onThreshold,
}: {
  rule: ModerationRule;
  onToggle: (next: boolean) => void;
  onThreshold: (next: number) => void;
}) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.aiConfig;
  const key = RULE_KEY[rule.id];
  const label = key ? c.rules[key].label : rule.label;
  const description = key ? c.rules[key].description : rule.description;
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <Shield className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">{label}</p>
          {rule.threshold !== undefined && rule.enabled && (
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              ≥ {f.number(rule.threshold, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        {rule.threshold !== undefined && rule.enabled && (
          <div className="mt-2 max-w-xs">
            <Slider
              value={[rule.threshold]}
              min={0}
              max={1}
              step={0.05}
              onValueChange={(v) => onThreshold(v[0] ?? rule.threshold ?? 0)}
              aria-label={label}
            />
          </div>
        )}
      </div>
      <Switch
        checked={rule.enabled}
        onCheckedChange={onToggle}
        aria-label={fmt(c.toggleRule, { rule: label })}
      />
    </div>
  );
}
