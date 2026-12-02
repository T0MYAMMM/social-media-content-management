"use client";

import * as React from "react";
import { RotateCcw, Save, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MODELS, PROVIDERS } from "./seed";
import { useAiConfigBindings } from "./bindings";
import { ProviderCard } from "./provider-card";
import { ModerationRowItem } from "./moderation-row";
import { ModelTab } from "./model-tab";
import { BlockHeader } from "../../ui/block-header";
import { SectionHeader } from "../../ui/section-header";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";

/** Real admin-panel "AI Config" block. BY-wave: 3-tab layout
 *  (Providers / Active model / Moderation) to reduce ~140vh scroll
 *  to per-tab focus. Header "Save changes" + "Reset" apply globally. */
export function AiConfigBlockView() {
  const { config, moderation, setConfig, toggleRule, setThreshold, reset } =
    useAiConfigBindings();
  const enabledRules = moderation.filter((r) => r.enabled).length;
  const t = useT();
  const c = t.adminBlocks.aiConfig;

  return (
    <div className="space-y-6 p-6">
      <BlockHeader
        title={c.title}
        meta={fmt(c.meta, {
          providers: PROVIDERS.length,
          models: MODELS.length,
          enabled: enabledRules,
          total: moderation.length,
        })}
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={reset}>
              <RotateCcw className="size-3.5" />
              {c.reset}
            </Button>
            <Button size="sm" className="gap-1.5">
              <Save className="size-3.5" />
              {c.saveChanges}
            </Button>
          </>
        }
      />

      <Tabs defaultValue="model">
        <TabsList>
          <TabsTrigger value="providers" className="text-xs">{c.tabs.providers}</TabsTrigger>
          <TabsTrigger value="model" className="text-xs">{c.tabs.model}</TabsTrigger>
          <TabsTrigger value="moderation" className="text-xs">{c.tabs.moderation}</TabsTrigger>
        </TabsList>

        <TabsContent value="providers" className="mt-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {PROVIDERS.map((p) => (
              <ProviderCard
                key={p.id}
                provider={p}
                modelCount={MODELS.filter((m) => m.provider === p.id).length}
              />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="model" className="mt-4">
          <ModelTab config={config} setConfig={setConfig} />
        </TabsContent>

        <TabsContent value="moderation" className="mt-4">
          <div className="overflow-hidden rounded-lg border bg-card">
            <SectionHeader
              icon={Shield}
              title={c.moderationRules}
              right={
                <span className="text-xs tabular-nums text-muted-foreground">
                  {fmt(c.activeCount, { enabled: enabledRules, total: moderation.length })}
                </span>
              }
            />
            <div className="divide-y">
              {moderation.map((r) => (
                <ModerationRowItem
                  key={r.id}
                  rule={r}
                  onToggle={(next) => toggleRule(r.id, next)}
                  onThreshold={(next) => setThreshold(r.id, next)}
                />
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <p className="text-xs text-muted-foreground">
        {rich(t.adminBlocks.demoNote, {
          slice: <code className="rounded bg-muted px-1 py-0.5 text-xs">ai-router</code>,
        })}
      </p>
    </div>
  );
}
