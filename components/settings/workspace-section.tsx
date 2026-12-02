"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { Database } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { useAiConfig, useStore } from "@/components/templates/personal-brand/shared/store";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import type { AiConfig } from "@/components/templates/personal-brand/shared/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/lib/i18n/provider";
import { SettingsForm, SettingsHeader } from "./settings-parts";

/** Workspace identity (settings.upsert, admin+). */
function SiteSettings() {
  const settings = useQuery(api.settings.get, {});
  const upsert = useMutation(api.settings.upsert);

  const [siteName, setSiteName] = React.useState("");
  const [tagline, setTagline] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [themeDefault, setThemeDefault] = React.useState("system");
  const t = useT();
  const st = t.settings;

  const [prevSettings, setPrevSettings] = React.useState<typeof settings>(undefined);
  if (settings !== prevSettings) {
    setPrevSettings(settings);
    if (settings !== undefined) {
      setSiteName((settings?.siteName as string) ?? "");
      setTagline((settings?.tagline as string) ?? "");
      setContactEmail((settings?.contactEmail as string) ?? "");
      setThemeDefault((settings?.themeDefault as string) ?? "system");
    }
  }

  const [saving, setSaving] = React.useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await upsert({
        siteName: siteName.trim(),
        tagline: tagline.trim(),
        contactEmail: contactEmail.trim(),
        themeDefault,
      });
      toast.success(st.saved);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsForm
      id="site"
      title={st.workspace}
      description={st.workspaceDescription}
      submitLabel={st.saveSettings}
      saving={saving}
      onSubmit={() => void save()}
    >
      <div className="space-y-1.5">
        <Label htmlFor="siteName">{st.workspaceName}</Label>
        <Input
          id="siteName"
          value={siteName}
          onChange={(e) => setSiteName(e.target.value)}
          placeholder="Cadence"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="tagline">{st.tagline}</Label>
        <Input
          id="tagline"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder={st.taglinePlaceholder}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contactEmail">{st.contactEmail}</Label>
          <Input
            id="contactEmail"
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="hello@example.com"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="themeDefault">{st.defaultTheme}</Label>
          <Select value={themeDefault} onValueChange={setThemeDefault}>
            <SelectTrigger id="themeDefault" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="light">{t.theme.light}</SelectItem>
              <SelectItem value="dark">{t.theme.dark}</SelectItem>
              <SelectItem value="system">{t.theme.system}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </SettingsForm>
  );
}

/** Copilot model settings (aiConfig.upsert through the store, admin+). */
const MODELS: { value: string; name: string; trait: "fast" | "balanced" | "deepest" }[] = [
  { value: "claude-haiku-4-5", name: "Claude Haiku 4.5", trait: "fast" },
  { value: "claude-sonnet-4-6", name: "Claude Sonnet 4.6", trait: "balanced" },
  { value: "claude-opus-4-8", name: "Claude Opus 4.8", trait: "deepest" },
];

function AiSettings() {
  const cfg = useAiConfig();
  const { dispatch } = useStore();
  const st = useT().settings;

  const [model, setModel] = React.useState<string>("claude-sonnet-4-6");
  const [temperature, setTemperature] = React.useState<number>(0.7);
  const [retrievalEnabled, setRetrievalEnabled] = React.useState<boolean>(true);
  const [systemOverlay, setSystemOverlay] = React.useState<string>("");

  const [prevCfg, setPrevCfg] = React.useState<typeof cfg | undefined>(undefined);
  if (cfg !== prevCfg) {
    setPrevCfg(cfg);
    setModel(cfg?.model ?? "claude-sonnet-4-6");
    setTemperature(cfg?.temperature ?? 0.7);
    setRetrievalEnabled(cfg?.retrievalEnabled ?? true);
    setSystemOverlay(cfg?.systemOverlay ?? "");
  }

  const [saving, setSaving] = React.useState(false);
  const save = () => {
    const patch: Partial<AiConfig> = {
      model,
      temperature,
      retrievalEnabled,
      systemOverlay: systemOverlay.trim(),
    };
    setSaving(true);
    void dispatch({ type: "ai.upsert", patch })
      .then((ok) => {
        if (ok) toast.success(st.configSaved);
      })
      .finally(() => setSaving(false));
  };

  return (
    <SettingsForm
      id="ai"
      title={st.copilot}
      description={st.copilotDescription}
      submitLabel={st.saveConfig}
      saving={saving}
      onSubmit={save}
    >
      <div className="space-y-1.5">
        <Label htmlFor="model">{st.model}</Label>
        <Select value={model} onValueChange={setModel}>
          <SelectTrigger id="model" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODELS.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.name} ({st.models[m.trait]})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="temperature">{st.temperature}</Label>
          <span className="text-xs font-medium text-muted-foreground">{temperature.toFixed(2)}</span>
        </div>
        <Slider
          id="temperature"
          min={0}
          max={1}
          step={0.05}
          value={[temperature]}
          onValueChange={(v) => setTemperature(v[0] ?? 0)}
        />
        <p className="text-xs text-muted-foreground">
          {st.temperatureHint}
        </p>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border/60 bg-card px-3 py-3">
        <div className="flex items-start gap-2">
          <Database className="mt-0.5 size-4 text-accent-ink" aria-hidden />
          <div className="space-y-0.5">
            <Label htmlFor="retrieval" className="text-sm">
              {st.retrieval}
            </Label>
            <p className="text-xs text-muted-foreground">
              {st.retrievalHint}
            </p>
          </div>
        </div>
        <Switch id="retrieval" checked={retrievalEnabled} onCheckedChange={setRetrievalEnabled} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="systemOverlay">{st.systemOverlay}</Label>
        <Textarea
          id="systemOverlay"
          value={systemOverlay}
          onChange={(e) => setSystemOverlay(e.target.value)}
          placeholder={st.systemOverlayPlaceholder}
          rows={4}
        />
      </div>

    </SettingsForm>
  );
}

/** Workspace: identity and Copilot, shared by every member. Admin+. */
export function WorkspaceSection() {
  const w = useT().settingsArea.workspace;
  return (
    <section className="space-y-6">
      <SettingsHeader title={w.title} description={w.description} />
      <SiteSettings />
      <AiSettings />
    </section>
  );
}
