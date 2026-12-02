"use client";

import * as React from "react";
import { Bot, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MODELS, PROVIDERS, TIER_META } from "./seed";
import { Knob, Stat } from "./knobs";
import { SectionHeader } from "../../ui/section-header";
import type { AiConfig, ProviderId } from "./types";
import { useT } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";

export function ModelTab({
  config,
  setConfig,
}: {
  config: AiConfig;
  setConfig: React.Dispatch<React.SetStateAction<AiConfig>>;
}) {
  const activeModel = MODELS.find((m) => m.id === config.activeModelId)!;
  const activeProvider = PROVIDERS.find((p) => p.id === activeModel.provider)!;
  const c = useT().adminBlocks.aiConfig;
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-lg border bg-card">
        <SectionHeader
          icon={Sparkles}
          title={c.activeModel}
          right={
            <Badge
              variant="outline"
              className={"text-xs uppercase " + TIER_META[activeModel.tier].tone}
            >
              {c.tiers[activeModel.tier]}
            </Badge>
          }
        />
        <div className="grid gap-3 p-4 md:grid-cols-[1fr_220px]">
          <Select
            value={config.activeModelId}
            onValueChange={(id) => setConfig((c) => ({ ...c, activeModelId: id }))}
          >
            <SelectTrigger aria-label={c.activeModel}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["anthropic", "openai", "mistral", "google"] as ProviderId[]).map((pid) => (
                <SelectGroup key={pid}>
                  <SelectLabel className="text-xs uppercase">
                    {PROVIDERS.find((p) => p.id === pid)?.label}
                  </SelectLabel>
                  {MODELS.filter((m) => m.provider === pid).map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.label}{" "}
                      <span className="ml-1 text-xs text-muted-foreground">
                        · {m.contextWindowK}K · ${m.inputCostUSD}/${m.outputCostUSD} {c.perMillion}
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label={c.context} value={`${activeModel.contextWindowK}K`} />
            <Stat label={c.inputCost} value={`$${activeModel.inputCostUSD}`} />
            <Stat label={c.outputCost} value={`$${activeModel.outputCostUSD}`} />
          </div>
        </div>
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          {rich(c.routedVia, {
            provider: <code className="rounded bg-muted px-1 py-0.5">{activeProvider.label}</code>,
          })}
        </p>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <SectionHeader
          icon={Bot}
          title={c.systemPromptTitle}
          right={
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {config.systemPrompt.length} / 4000
            </span>
          }
        />
        <div className="space-y-4 p-4">
          <Textarea
            value={config.systemPrompt}
            onChange={(e) => setConfig((c) => ({ ...c, systemPrompt: e.target.value }))}
            rows={4}
            className="font-mono text-xs"
            maxLength={4000}
            aria-label={c.systemPrompt}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <Knob
              label={c.temperature}
              value={config.temperature}
              min={0}
              max={1}
              step={0.05}
              format={(v) => v.toFixed(2)}
              onChange={(v) => setConfig((c) => ({ ...c, temperature: v }))}
            />
            <Knob
              label={c.maxTokens}
              value={config.maxOutputTokens}
              min={256}
              max={8192}
              step={256}
              format={(v) => v.toString()}
              onChange={(v) => setConfig((c) => ({ ...c, maxOutputTokens: v }))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
