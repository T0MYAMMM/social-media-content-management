"use client";

import { useMutation, useQuery } from "convex/react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { NOTIFICATION_KEYS, type NotificationKey } from "@/convex/lib/notifications";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { useT } from "@/lib/i18n/provider";
import { SettingsHeader } from "./settings-parts";

/** Notifications: one switch per alert; each change saves at once. */
export function NotificationsSection() {
  const prefs = useQuery(api.notificationPrefs.get);
  const update = useMutation(api.notificationPrefs.update).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(api.notificationPrefs.get, {});
    if (current) store.setQuery(api.notificationPrefs.get, {}, { ...current, ...args });
  });
  const t = useT();
  const s = t.settingsArea.notifications;

  const toggle = async (key: NotificationKey, value: boolean) => {
    try {
      await update({ [key]: value });
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  return (
    <section>
      <SettingsHeader title={s.title} description={s.description} />
      <Card className="gap-0 py-0">
        {prefs === undefined ? (
          <p role="status" className="flex items-center gap-2 px-5 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t.common.loading}
          </p>
        ) : (
          <ul className="divide-y">
            {NOTIFICATION_KEYS.map((key) => {
              const id = `pref-${key}`;
              return (
                <li key={key}>
                  {/* The whole row is the label, so it is a large target for the small switch. */}
                  <label htmlFor={id} className="flex cursor-pointer items-center gap-4 px-5 py-4">
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block text-sm font-medium">{s.prefs[key].label}</span>
                      <span id={`${id}-hint`} className="block text-sm text-muted-foreground">
                        {s.prefs[key].hint}
                      </span>
                    </span>
                    <Switch
                      id={id}
                      checked={prefs[key]}
                      onCheckedChange={(v) => void toggle(key, v)}
                      aria-describedby={`${id}-hint`}
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </section>
  );
}
