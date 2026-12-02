import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("convex/react", () => ({
  useQuery: () => undefined,
  useMutation: () => async () => null,
  useAction: () => async () => null,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
  usePathname: () => "/dashboard/admin/admin-panel/webhooks",
  useSearchParams: () => new URLSearchParams(),
}));

const { I18nProvider } = await import("../lib/i18n/provider");
const { EndpointCard } = await import(
  "../components/templates/_shared/admin-panel/blocks/webhooks/endpoint-card"
);

const LONG_URL = `https://hooks.example.com/services/${"a".repeat(120)}?token=xyz`;

function endpoint(overrides: Record<string, unknown> = {}) {
  return {
    _id: "e1",
    url: LONG_URL,
    description: "",
    events: ["post.published", "inbox.received"],
    active: true,
    secretHint: "whsec_…abcd",
    createdAt: Date.parse("2026-11-20T10:00:00Z"),
    createdBy: "u1",
    createdByName: "QA Admin",
    consecutiveFailures: 0,
    unhealthy: false,
    pausedAt: null,
    pausedReason: null,
    lastAttemptAt: null,
    lastSuccessAt: null,
    ...overrides,
  };
}

function render(e: ReturnType<typeof endpoint>, locale: "en" | "id" = "en") {
  return renderToString(
    createElement(
      I18nProvider,
      { locale },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      createElement(EndpointCard, { endpoint: e as any, onAction: () => {} }),
    ),
  );
}

describe("webhook endpoint card", () => {
  it("shows the full URL, named by host when there is no description", () => {
    const html = render(endpoint());
    expect(html).toContain("hooks.example.com</h3>");
    expect(html).toContain(LONG_URL.split("?")[0]);
    expect(html).toContain("Post published");
    expect(html).toContain("Message received");
    expect(html).not.toContain("Failing");
  });

  it("marks an unhealthy endpoint with its failures in a row", () => {
    const html = render(endpoint({ unhealthy: true, consecutiveFailures: 6, description: "Zapier" }));
    expect(html).toContain("Zapier</h3>");
    expect(html).toContain("Failing");
    expect(html).toContain("6 deliveries in a row failed");
  });

  it("shows an auto-paused endpoint with its reason and what turning it on does", () => {
    const html = render(
      endpoint({
        active: false,
        unhealthy: true,
        consecutiveFailures: 20,
        pausedAt: Date.now() - 3_600_000,
        pausedReason: "Turned off after 20 failed attempts in a row.",
      }),
    );
    expect(html).toContain("Paused automatically");
    expect(html).toContain("Turned off after 20 failed attempts in a row.");
    expect(html).toContain("Turning it back on resets the failure count.");
    expect(html).not.toContain("deliveries in a row failed");
  });

  it("shows the auto-pause reason in Indonesian", () => {
    const html = render(
      endpoint({ active: false, pausedAt: Date.now(), pausedReason: "Turned off after 20 failed attempts in a row." }),
      "id",
    );
    expect(html).toContain("Dijeda otomatis");
    expect(html).toContain("Dimatikan setelah 20 percobaan gagal berturut-turut.");
  });

  it("shows a turned-off endpoint without a pause reason as plain Off", () => {
    const html = render(endpoint({ active: false, pausedAt: null, pausedReason: null }));
    expect(html).toContain("Off");
    expect(html).not.toContain("Paused automatically");
  });

  it("renders in Indonesian", () => {
    const html = render(endpoint({ active: false }), "id");
    expect(html).toContain("Nonaktif");
    expect(html).toContain("Postingan terbit");
  });
});
