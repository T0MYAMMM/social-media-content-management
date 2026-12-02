"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAction, useMutation, useQuery } from "convex/react";
import { KeyRound, Loader2, Plus, Webhook } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CopyButton } from "@/components/shared/copy-button";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";
import { BlockHeader } from "../../ui/block-header";
import { DeliveriesTab, type DeliveryFilters } from "./deliveries-tab";
import { EndpointCard, type EndpointAction } from "./endpoint-card";
import { EndpointFormDialog, type FormTarget } from "./endpoint-form";
import { SecretDialog, type RevealedSecret } from "./secret-dialog";
import { SignatureTab } from "./signature-tab";
import { DELIVERY_STATUSES, endpointName, type DeliveryStatus, type Endpoint } from "./types";

const TABS = ["endpoints", "deliveries", "signature"] as const;
type Tab = (typeof TABS)[number];

const KEY_NAME = "TOKEN_ENCRYPTION_KEY";
const KEY_COMMAND = `npx convex env set ${KEY_NAME} "$(openssl rand -base64 32)"`;

/** Tab, endpoint and status filters and the page live in the URL so a view can be shared. */
function useWebhookUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const rawTab = params.get("tab");
  const tab: Tab = (TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as Tab) : "endpoints";
  const rawStatus = params.get("status");
  const filters: DeliveryFilters = {
    endpoint: params.get("endpoint") ?? undefined,
    status: (DELIVERY_STATUSES as readonly string[]).includes(rawStatus ?? "") ? (rawStatus as DeliveryStatus) : undefined,
    page: Math.max(1, Math.floor(Number(params.get("page")) || 1)),
  };

  const update = (patch: Partial<Record<"tab" | "endpoint" | "status" | "page", string | number | undefined>>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || (key === "tab" && value === "endpoints") || (key === "page" && value === 1)) next.delete(key);
      else next.set(key, String(value));
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  return { tab, filters, update };
}

/**
 * Admin Panel > Webhooks: endpoints (add, edit, turn on or off, test, rotate
 * the secret, delete), recent deliveries with resend, and how to verify the
 * signature. Admin+.
 */
export function WebhooksView() {
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks;
  const config = useQuery(api.webhooks.config);
  const endpoints = useQuery(api.webhooks.list);
  const { tab, filters, update } = useWebhookUrlState();

  const [form, setForm] = React.useState<FormTarget | null>(null);
  const [revealed, setRevealed] = React.useState<RevealedSecret | null>(null);
  const [confirm, setConfirm] = React.useState<{ kind: "rotate" | "remove"; endpoint: Endpoint } | null>(null);

  if (config === undefined || endpoints === undefined) {
    return (
      <div className="reveal space-y-6 p-6">
        <BlockHeader title={c.title} meta={c.intro} />
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t.common.loading}
        </p>
      </div>
    );
  }

  const atLimit = endpoints.length >= config.maxEndpoints;
  const canCreate = config.encryptionKeySet && !atLimit;
  const active = endpoints.filter((e) => e.active).length;
  const failing = endpoints.filter((e) => e.active && e.unhealthy).length;
  const paused = endpoints.filter((e) => !e.active && e.pausedAt !== null).length;

  const onAction = (action: EndpointAction, endpoint: Endpoint) => {
    if (action === "edit") setForm({ mode: "edit", endpoint });
    else if (action === "deliveries") update({ tab: "deliveries", endpoint: endpoint._id, status: undefined, page: 1 });
    else setConfirm({ kind: action, endpoint });
  };

  return (
    <div className="reveal space-y-6 p-6">
      <BlockHeader
        title={c.title}
        meta={
          <>
            {c.intro}
            {endpoints.length > 0 ? (
              <span className="mt-1 block">
                {fmt(c.summary, {
                  endpoints: f.plural(endpoints.length, c.endpointCount),
                  active: f.number(active),
                  failing: f.number(failing),
                })}
                {paused > 0 ? ` · ${fmt(c.summaryPaused, { count: f.number(paused) })}` : null}
              </span>
            ) : null}
          </>
        }
        actions={
          <Button onClick={() => setForm({ mode: "create" })} disabled={!canCreate}>
            <Plus aria-hidden />
            {c.add}
          </Button>
        }
      />

      {!config.encryptionKeySet ? <KeySetupNotice /> : null}
      {config.encryptionKeySet && atLimit ? (
        <p className="text-sm text-muted-foreground">{fmt(c.limitReached, { max: config.maxEndpoints })}</p>
      ) : null}

      <Tabs value={tab} onValueChange={(v) => update({ tab: v, page: 1 })}>
        <TabsList
          aria-label={c.title}
          className="max-w-full justify-start overflow-x-auto overflow-y-hidden group-data-[orientation=horizontal]/tabs:h-[50px]"
        >
          {TABS.map((key) => (
            <TabsTrigger key={key} value={key} className="min-w-11 flex-none px-3">
              {c.tabs[key]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="endpoints" className="mt-4">
          {endpoints.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Webhook aria-hidden />
                </EmptyMedia>
                <EmptyTitle>{c.empty.title}</EmptyTitle>
                <EmptyDescription>{config.encryptionKeySet ? c.empty.body : c.empty.bodyNoKey}</EmptyDescription>
              </EmptyHeader>
              {canCreate ? (
                <EmptyContent>
                  <Button onClick={() => setForm({ mode: "create" })}>
                    <Plus aria-hidden />
                    {c.add}
                  </Button>
                </EmptyContent>
              ) : null}
            </Empty>
          ) : (
            <ul className="space-y-3">
              {endpoints.map((e) => (
                <li key={e._id}>
                  <EndpointCard endpoint={e} onAction={onAction} />
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="deliveries" className="mt-4">
          <DeliveriesTab endpoints={endpoints} config={config} filters={filters} onFiltersChange={update} />
        </TabsContent>

        <TabsContent value="signature" className="mt-4">
          <SignatureTab config={config} />
        </TabsContent>
      </Tabs>

      <EndpointFormDialog
        target={form}
        config={config}
        onClose={() => setForm(null)}
        onCreated={(secret) => {
          setForm(null);
          setRevealed({ kind: "created", secret });
        }}
      />
      <SecretDialog revealed={revealed} onClose={() => setRevealed(null)} />
      <ConfirmDialog
        confirm={confirm}
        onClose={() => setConfirm(null)}
        onRotated={(secret) => setRevealed({ kind: "rotated", secret })}
      />
    </div>
  );
}

function KeySetupNotice() {
  const c = useI18n().t.adminBlocks.webhooks.setup;
  return (
    <Alert>
      <KeyRound aria-hidden />
      <AlertTitle>{c.title}</AlertTitle>
      <AlertDescription className="min-w-0 grid-cols-1 space-y-3">
        <p>{rich(c.body, { name: <code className="font-mono text-xs text-foreground">{KEY_NAME}</code> })}</p>
        <div className="flex w-full items-center gap-2 rounded-md border bg-card py-1 pr-1 pl-3">
          <code className="min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap text-foreground">
            {KEY_COMMAND}
          </code>
          <CopyButton value={KEY_COMMAND} label={c.copyCommand} className="shrink-0" />
        </div>
      </AlertDescription>
    </Alert>
  );
}

/** Rotate the secret or delete the endpoint, after an explicit confirm. */
function ConfirmDialog({
  confirm,
  onClose,
  onRotated,
}: {
  confirm: { kind: "rotate" | "remove"; endpoint: Endpoint } | null;
  onClose: () => void;
  onRotated: (secret: string) => void;
}) {
  const t = useI18n().t;
  const c = t.adminBlocks.webhooks;
  const rotateSecret = useAction(api.webhooks.rotateSecret);
  const remove = useMutation(api.webhooks.remove);
  const [busy, setBusy] = React.useState(false);

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === "rotate") {
        const { secret } = await rotateSecret({ id: confirm.endpoint._id });
        onClose();
        onRotated(secret);
      } else {
        await remove({ id: confirm.endpoint._id });
        toast.success(c.remove.done);
        onClose();
      }
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const rotate = confirm?.kind === "rotate";
  return (
    <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        {confirm ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{rotate ? c.rotate.title : c.remove.title}</AlertDialogTitle>
              <AlertDialogDescription className="break-words">
                {rotate
                  ? fmt(c.rotate.body, { name: endpointName(confirm.endpoint) })
                  : fmt(c.remove.body, { url: confirm.endpoint.url })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>{c.form.cancel}</AlertDialogCancel>
              <AlertDialogAction
                variant={rotate ? "default" : "destructive"}
                disabled={busy}
                onClick={(e) => {
                  e.preventDefault();
                  void run();
                }}
              >
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {rotate ? c.rotate.confirm : c.remove.confirm}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}
