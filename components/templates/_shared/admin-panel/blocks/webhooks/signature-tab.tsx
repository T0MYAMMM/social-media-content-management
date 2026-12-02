"use client";

import * as React from "react";
import {
  TEST_EVENT,
  buildBody,
  inboxEventData,
  postEventData,
  testEventData,
} from "@/convex/lib/webhooks";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CopyButton } from "@/components/shared/copy-button";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";
import { eventLabel, type WebhookConfig } from "./types";

const SAMPLE_TIME = Date.parse("2026-12-02T09:30:00Z");

/** A realistic body for each event, built by the same code the server uses. */
function sampleBody(event: string): string {
  const id = `evt_${event.replace(".", "_")}_sample`;
  const post = (stage: string, extra: Record<string, unknown> = {}) =>
    postEventData({
      _id: "k57a1b2c3d4e5f6g7h8j9",
      title: "Launch day recap",
      platform: "instagram",
      format: "carousel",
      stage,
      caption: "Three things we learned this week.",
      scheduledAt: SAMPLE_TIME,
      ...extra,
    });
  const data =
    event === "post.published"
      ? post("published", {
          publishedAt: SAMPLE_TIME,
          permalink: "https://www.instagram.com/p/C0abc123/",
          externalId: "17912345678901234",
          attempts: 1,
        })
      : event === "post.failed"
        ? post("failed", { lastError: "The media could not be fetched.", attempts: 3 })
        : event === "post.scheduled"
          ? post("scheduled")
          : event === "inbox.received"
            ? inboxEventData({
                _id: "m81c2d3e4f5g6h7j8k9",
                platform: "threads",
                type: "reply",
                author: "@reader",
                text: "Where can I read the full thread?",
                status: "unread",
                sentiment: "neutral",
                ts: SAMPLE_TIME,
              })
            : testEventData();
  return JSON.stringify(JSON.parse(buildBody(id, event, SAMPLE_TIME, data)), null, 2);
}

function verifyCode(header: string): string {
  return `import crypto from "node:crypto";

const TOLERANCE_SECONDS = 5 * 60;

export function verifyCadenceSignature(rawBody, header, secret) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2)));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || !/^[0-9a-f]{64}$/.test(parts.v1 ?? "")) return false;
  if (Math.abs(Date.now() / 1000 - t) > TOLERANCE_SECONDS) return false;
  const expected = crypto.createHmac("sha256", secret).update(\`\${parts.t}.\${rawBody}\`).digest();
  return crypto.timingSafeEqual(expected, Buffer.from(parts.v1, "hex"));
}

app.post("/webhooks/cadence", express.raw({ type: "application/json" }), (req, res) => {
  const rawBody = req.body.toString("utf8");
  const header = req.get("${header}") ?? "";
  if (!verifyCadenceSignature(rawBody, header, process.env.CADENCE_WEBHOOK_SECRET)) {
    return res.status(400).end();
  }
  res.status(200).end();
  const event = JSON.parse(rawBody);
  handleEvent(event);
});
`;
}

function CodeBlock({ code, copyLabel, label }: { code: string; copyLabel: string; label?: string }) {
  return (
    <div className="relative min-w-0">
      <pre
        aria-label={label}
        className="max-h-[28rem] overflow-auto rounded-md border bg-surface-2/60 p-4 pr-14 font-mono text-xs leading-relaxed"
      >
        <code>{code}</code>
      </pre>
      <CopyButton value={code} label={copyLabel} className="absolute top-1 right-1 bg-surface-2/90" />
    </div>
  );
}

const code = (text: string) => <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-xs">{text}</code>;

/** How to verify X-Cadence-Signature, retry behaviour and a sample body per event. */
export function SignatureTab({ config }: { config: WebhookConfig }) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks.signature;
  const header = config.signatureHeader;
  const samples = [...config.events, TEST_EVENT];
  const [sample, setSample] = React.useState<string>(samples[0]);

  const delay = (seconds: number) =>
    seconds < 3600
      ? f.number(seconds / 60, { style: "unit", unit: "minute", unitDisplay: "short" })
      : f.number(seconds / 3600, { style: "unit", unit: "hour", unitDisplay: "short" });
  const delays = new Intl.ListFormat(f.tag, { type: "conjunction" }).format(config.retryDelaysSeconds.map(delay));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <Card className="gap-4 p-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">{c.title}</h2>
            <p className="text-sm text-muted-foreground">{c.intro}</p>
          </div>

          <section className="space-y-2">
            <h3 className="text-sm font-medium">{c.headersTitle}</h3>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="font-mono text-xs break-all">
                  {header}: t=1764667800,v1=5257a8…
                </dt>
                <dd className="mt-0.5 text-muted-foreground">{rich(c.headers.signature, { t: code("t"), v1: code("v1") })}</dd>
              </div>
              <div>
                <dt className="font-mono text-xs">X-Cadence-Event</dt>
                <dd className="mt-0.5 text-muted-foreground">{c.headers.event}</dd>
              </div>
              <div>
                <dt className="font-mono text-xs">X-Cadence-Delivery</dt>
                <dd className="mt-0.5 text-muted-foreground">{c.headers.delivery}</dd>
              </div>
            </dl>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-medium">{c.stepsTitle}</h3>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground marker:text-foreground">
              <li>{rich(c.step1, { header: code(header) })}</li>
              <li>{rich(c.step2, { signed: code("${t}.${body}"), prefix: code("whsec_") })}</li>
              <li>{c.step3}</li>
              <li>{c.step4}</li>
            </ol>
          </section>

          <section className="space-y-1">
            <h3 className="text-sm font-medium">{c.duplicatesTitle}</h3>
            <p className="text-sm text-muted-foreground">
              {rich(c.duplicatesBody, { id: code("id"), seconds: f.number(config.timeoutSeconds) })}
            </p>
          </section>

          <section className="space-y-1">
            <h3 className="text-sm font-medium">{c.retriesTitle}</h3>
            <p className="text-sm text-muted-foreground">
              {fmt(c.retriesBody, {
                delays,
                max: config.maxAttempts,
                unhealthy: config.unhealthyAfter,
                paused: config.autoPauseAfter,
                days: config.retentionDays,
              })}
            </p>
          </section>
        </Card>

        <Card className="gap-3 p-5">
          <h2 className="text-base font-semibold">{c.exampleTitle}</h2>
          <CodeBlock code={verifyCode(header)} copyLabel={c.copyCode} label={c.exampleTitle} />
        </Card>
      </div>

      <Card className="min-w-0 gap-3 self-start p-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{c.samplesTitle}</h2>
          <p className="text-sm text-muted-foreground">{c.samplesIntro}</p>
        </div>
        <Tabs value={sample} onValueChange={setSample} className="min-w-0">
          <TabsList
            aria-label={c.samplesLabel}
            className="w-full justify-start overflow-x-auto overflow-y-hidden group-data-[orientation=horizontal]/tabs:h-[50px]"
          >
            {samples.map((event) => (
              <TabsTrigger key={event} value={event} className="flex-none px-3">
                {eventLabel(t, event)}
              </TabsTrigger>
            ))}
          </TabsList>
          {samples.map((event) => (
            <TabsContent key={event} value={event} className="mt-2 space-y-2">
              <p className="font-mono text-xs text-muted-foreground">{event}</p>
              <CodeBlock code={sampleBody(event)} copyLabel={c.copySample} label={eventLabel(t, event)} />
            </TabsContent>
          ))}
        </Tabs>
      </Card>
    </div>
  );
}
