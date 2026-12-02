"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Database, Info, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { TONES, type ToneKey } from "../../ui/tones";

type Overview = FunctionReturnType<typeof api.aiConfig.overview>;
type Tier = Overview["models"][number]["tier"];

const TIER_TONE: Record<Tier, ToneKey> = { fast: "info", balanced: "success", frontier: "accent" };

/** Temperature shown while none is saved: the provider's own default. */
const PROVIDER_DEFAULT_TEMPERATURE = 1;

type Draft = { model: string; temperature: number | null; retrievalEnabled: boolean; systemOverlay: string };

const draftFrom = (o: Overview): Draft => ({
  model: o.activeModel,
  temperature: o.temperature,
  retrievalEnabled: o.retrievalEnabled,
  systemOverlay: o.systemOverlay,
});

/** The fields that differ from what is saved (an invalid saved model always counts). */
function changes(o: Overview, d: Draft) {
  const patch: { model?: string; temperature?: number; retrievalEnabled?: boolean; systemOverlay?: string } = {};
  if (d.model !== o.activeModel || o.storedModelInvalid) patch.model = d.model;
  if (d.temperature !== null && d.temperature !== o.temperature) patch.temperature = d.temperature;
  if (d.retrievalEnabled !== o.retrievalEnabled) patch.retrievalEnabled = d.retrievalEnabled;
  if (d.systemOverlay.trim() !== o.systemOverlay) patch.systemOverlay = d.systemOverlay.trim();
  return patch;
}

/** Model, temperature, retrieval and extra instructions (aiConfig.upsert, admin+). */
export function CopilotSettings({ overview, embeddingsReady }: { overview: Overview; embeddingsReady: boolean | null }) {
  const t = useT();
  const c = t.adminBlocks.aiConfig.settings;
  const upsert = useMutation(api.aiConfig.upsert);

  const [draft, setDraft] = React.useState<Draft>(() => draftFrom(overview));
  // Follow the saved values when they change (after a save, or another admin's).
  const [seen, setSeen] = React.useState(overview);
  if (seen !== overview) {
    setSeen(overview);
    setDraft(draftFrom(overview));
  }
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const [saving, setSaving] = React.useState(false);
  const pending = changes(overview, draft);
  const dirty = Object.keys(pending).length > 0;

  const save = async () => {
    if (!dirty) return;
    setSaving(true);
    try {
      await upsert(pending);
      toast.success(c.saved);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  const selected = overview.models.find((m) => m.id === draft.model) ?? overview.models[0];
  const samplers = overview.models.filter((m) => m.samplingParams).map((m) => m.label);
  const defaultLabel = overview.models.find((m) => m.id === overview.defaultModel)?.label ?? overview.defaultModel;

  return (
    <form
      aria-labelledby="ai-settings"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle id="ai-settings" className="text-lg">
            {c.title}
          </CardTitle>
          <CardDescription>{c.intro}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {overview.storedModelInvalid ? (
            <Alert>
              <Info aria-hidden />
              <AlertDescription>{fmt(c.storedInvalid, { model: defaultLabel })}</AlertDescription>
            </Alert>
          ) : null}

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">{c.model}</legend>
            <RadioGroup
              value={draft.model}
              onValueChange={(model) => set({ model })}
              className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
            >
              {overview.models.map((m) => {
                const id = `model-${m.id}`;
                const checked = draft.model === m.id;
                return (
                  <Label
                    key={m.id}
                    htmlFor={id}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-4 font-normal transition-colors hover:bg-surface-2/60",
                      checked && "border-primary bg-surface-2/60",
                    )}
                  >
                    <RadioGroupItem id={id} value={m.id} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold">{m.label}</span>
                        {m.id === overview.activeModel ? (
                          <Badge variant="outline" className={TONES.success.badge}>
                            {c.current}
                          </Badge>
                        ) : null}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <Badge variant="outline" className={TONES[TIER_TONE[m.tier]].badge}>
                          {c.tiers[m.tier]}
                        </Badge>
                        <span>{m.samplingParams ? c.usesTemperature : c.ignoresTemperature}</span>
                        {m.id === overview.defaultModel ? <span>· {c.defaultModel}</span> : null}
                      </span>
                    </span>
                  </Label>
                );
              })}
            </RadioGroup>
          </fieldset>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <Label id="ai-temperature-label">{c.temperature}</Label>
              <span className="text-sm font-medium tabular-nums">
                {draft.temperature === null ? c.temperatureUnsetShort : draft.temperature.toFixed(2)}
              </span>
            </div>
            <Slider
              aria-labelledby="ai-temperature-label"
              aria-describedby="ai-temperature-hint"
              min={0}
              max={1}
              step={0.05}
              disabled={!selected.samplingParams}
              value={[draft.temperature ?? PROVIDER_DEFAULT_TEMPERATURE]}
              onValueChange={(v) => set({ temperature: v[0] ?? 0 })}
              className="py-3"
            />
            <p id="ai-temperature-hint" className="text-xs text-muted-foreground">
              {selected.samplingParams
                ? draft.temperature === null
                  ? `${c.temperatureHint} ${c.temperatureUnset}`
                  : c.temperatureHint
                : fmt(c.temperatureIgnored, { model: selected.label, supported: samplers.join(", ") })}
            </p>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
            <div className="flex items-start gap-3">
              <Database className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
              <div className="space-y-1">
                <Label htmlFor="ai-retrieval">{c.retrieval}</Label>
                <p id="ai-retrieval-hint" className="text-xs text-muted-foreground">
                  {c.retrievalHint}
                  {embeddingsReady === false ? ` ${c.retrievalNoKey}` : ""}
                </p>
              </div>
            </div>
            <Switch
              id="ai-retrieval"
              aria-describedby="ai-retrieval-hint"
              checked={draft.retrievalEnabled}
              onCheckedChange={(retrievalEnabled) => set({ retrievalEnabled })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-overlay">{c.systemOverlay}</Label>
            <Textarea
              id="ai-overlay"
              aria-describedby="ai-overlay-hint"
              value={draft.systemOverlay}
              onChange={(e) => set({ systemOverlay: e.target.value })}
              placeholder={c.systemOverlayPlaceholder}
              rows={4}
            />
            <p id="ai-overlay-hint" className="text-xs text-muted-foreground">
              {c.systemOverlayHint}
            </p>
          </div>
        </CardContent>
        <CardFooter className="flex-wrap gap-3 border-t">
          <Button type="submit" disabled={saving || !dirty}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
            {saving ? t.common.saving : c.save}
          </Button>
          {!dirty ? <span className="text-sm text-muted-foreground">{c.unchanged}</span> : null}
        </CardFooter>
      </Card>
    </form>
  );
}
