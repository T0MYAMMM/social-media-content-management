"use client";

import * as React from "react";
import { useAction, useMutation } from "convex/react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/i18n/provider";
import { eventHint, eventLabel, type Endpoint, type WebhookConfig } from "./types";

export type FormTarget = { mode: "create" } | { mode: "edit"; endpoint: Endpoint };

/**
 * Add or edit an endpoint. Creating returns the signing secret once, which the
 * parent shows with `onCreated`. Editing sends only the fields that changed.
 */
export function EndpointFormDialog({
  target,
  config,
  onClose,
  onCreated,
}: {
  target: FormTarget | null;
  config: WebhookConfig;
  onClose: () => void;
  onCreated: (secret: string) => void;
}) {
  const c = useT().adminBlocks.webhooks.form;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {target ? (
          <>
            <DialogHeader>
              <DialogTitle>{target.mode === "create" ? c.createTitle : c.editTitle}</DialogTitle>
              <DialogDescription>{c.intro}</DialogDescription>
            </DialogHeader>
            {/* Keyed so each open starts from the endpoint's saved values. */}
            <EndpointForm
              key={target.mode === "edit" ? target.endpoint._id : "new"}
              target={target}
              config={config}
              onClose={onClose}
              onCreated={onCreated}
            />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EndpointForm({
  target,
  config,
  onClose,
  onCreated,
}: {
  target: FormTarget;
  config: WebhookConfig;
  onClose: () => void;
  onCreated: (secret: string) => void;
}) {
  const t = useT();
  const c = t.adminBlocks.webhooks.form;
  const create = useAction(api.webhooks.create);
  const update = useMutation(api.webhooks.update);
  const saved = target.mode === "edit" ? target.endpoint : null;

  const [url, setUrl] = React.useState(saved?.url ?? "");
  const [description, setDescription] = React.useState(saved?.description ?? "");
  const [events, setEvents] = React.useState<string[]>(saved?.events ?? [...config.events]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const toggleEvent = (event: string, on: boolean) =>
    setEvents((list) => (on ? config.events.filter((e) => e === event || list.includes(e)) : list.filter((e) => e !== event)));

  const submit = async () => {
    setError(null);
    setSaving(true);
    try {
      if (!saved) {
        const result = await create({ url: url.trim(), description: description.trim() || undefined, events });
        onCreated(result.secret);
      } else {
        const patch: { url?: string; description?: string; events?: string[] } = {};
        if (url.trim() !== saved.url) patch.url = url.trim();
        if (description.trim() !== saved.description) patch.description = description.trim();
        if (events.join() !== saved.events.join()) patch.events = events;
        if (Object.keys(patch).length > 0) await update({ id: saved._id, ...patch });
        toast.success(c.saved);
        onClose();
      }
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="webhook-url">{c.url}</Label>
        <Input
          id="webhook-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          required
          placeholder="https://"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-describedby="webhook-url-hint"
          className="h-11 font-mono text-sm"
        />
        <p id="webhook-url-hint" className="text-xs text-muted-foreground">
          {config.allowLocalhost ? c.urlHintLocal : c.urlHint}
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="webhook-description">{c.description}</Label>
        <Input
          id="webhook-description"
          maxLength={200}
          placeholder={c.descriptionPlaceholder}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="h-11"
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{c.events}</legend>
        <p className="text-xs text-muted-foreground">{c.eventsHint}</p>
        <div className="space-y-1">
          {config.events.map((event) => {
            const id = `webhook-event-${event.replace(".", "-")}`;
            return (
              <Label
                key={event}
                htmlFor={id}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 font-normal hover:bg-surface-2/60"
              >
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  checked={events.includes(event)}
                  onCheckedChange={(v) => toggleEvent(event, v === true)}
                />
                <span className="space-y-0.5">
                  <span className="block text-sm font-medium">{eventLabel(t, event)}</span>
                  <span className="block text-xs text-muted-foreground">
                    <code className="font-mono">{event}</code> · {eventHint(t, event)}
                  </span>
                </span>
              </Label>
            );
          })}
        </div>
      </fieldset>

      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {c.cancel}
        </Button>
        <Button type="submit" disabled={saving || events.length === 0 || url.trim() === ""}>
          {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {saved ? c.save : c.create}
        </Button>
      </DialogFooter>
    </form>
  );
}
