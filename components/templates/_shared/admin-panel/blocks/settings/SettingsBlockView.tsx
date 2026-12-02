"use client";

import * as React from "react";
import { AlertTriangle, Save, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSettingsBindings } from "./bindings";
import { IdentityForm } from "./identity-form";
import { IntegrationGrid } from "./integration-grid";
import { ApiKeysList } from "./api-keys-list";
import { BlockHeader } from "../../ui/block-header";
import { SectionHeader } from "../../ui/section-header";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";

/** Real admin-panel "Settings" block — sixth + final BS-pattern impl.
 *  Pure client demo: 4-tab layout (Identity, Integrations, API keys,
 *  Danger zone). Identity has live workspace name/slug/timezone/lang/
 *  contact-email editor with slug auto-sanitization. Integrations
 *  shows 6 services (Slack, Resend, Stripe, Vercel, GitHub, DOKU)
 *  with connected/disconnected/error states + per-service docs links.
 *  API keys list supports revoke + create (presentational). Danger
 *  zone has 3 confirmation actions (transfer / archive / delete) all
 *  marked destructive. No persistence — resets on browser reload. */
export function SettingsBlockView() {
  const { identity, integrations, setIdentity } = useSettingsBindings();
  const connectedCount = integrations.filter((i) => i.status === "connected").length;
  const c = useT().adminBlocks.settings;
  return (
    <div className="space-y-6 p-6">
      <BlockHeader
        title={c.title}
        meta={fmt(c.meta, {
          name: identity.name,
          timezone: identity.timezone,
          connected: connectedCount,
          total: integrations.length,
        })}
        actions={
          <Button size="sm" className="gap-1.5">
            <Save className="size-3.5" />
            {c.saveChanges}
          </Button>
        }
      />

      <Tabs defaultValue="identity">
        <TabsList>
          <TabsTrigger value="identity" className="text-xs">
            {c.tabs.identity}
          </TabsTrigger>
          <TabsTrigger value="integrations" className="text-xs">
            {c.tabs.integrations}
          </TabsTrigger>
          <TabsTrigger value="keys" className="text-xs">
            {c.tabs.keys}
          </TabsTrigger>
          <TabsTrigger value="danger" className="text-xs">
            {c.tabs.danger}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="identity" className="mt-4">
          <div className="overflow-hidden rounded-lg border bg-card">
            <SectionHeader icon={Settings2} title={c.identityTitle} />
            <div className="p-4">
              <IdentityForm identity={identity} setIdentity={setIdentity} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="integrations" className="mt-4">
          <IntegrationGrid />
        </TabsContent>

        <TabsContent value="keys" className="mt-4">
          <ApiKeysList />
        </TabsContent>

        <TabsContent value="danger" className="mt-4">
          <DangerZone />
        </TabsContent>
      </Tabs>

      <p className="text-xs text-muted-foreground">
        {c.demoNote}
      </p>
    </div>
  );
}

function DangerZone() {
  const c = useT().adminBlocks.settings;
  const actions = (["transfer", "archive", "delete"] as const).map((id) => ({ id, ...c.dangerActions[id] }));
  return (
    <div className="overflow-hidden rounded-lg border border-destructive/30 bg-card">
      <div className="flex items-center gap-2 border-b border-destructive/30 bg-destructive/5 px-4 py-2">
        <AlertTriangle className="size-3.5 text-destructive" />
        <h2 className="text-sm font-semibold text-destructive">{c.danger}</h2>
      </div>
      <div className="divide-y">
        {actions.map((a) => (
          <div key={a.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{a.label}</p>
              <p className="text-xs text-muted-foreground">{a.desc}</p>
            </div>
            <Button variant="destructive" size="sm" className="text-xs">
              {a.cta}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
