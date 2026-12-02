import { describe, expect, it, vi } from "vitest";
import {
  CLAUDE_MODELS,
  DEFAULT_MODEL_ID,
  isAllowedModel,
  isValidTemperature,
  modelAwareFetch,
  prepareMessagesBody,
  resolveModel,
} from "../convex/lib/aiModels";
import { providerStatus, summarizeUsage } from "../convex/lib/aiStatus";

describe("model allow-list", () => {
  it("keeps the previous default and lists the current Claude 5 models", () => {
    expect(isAllowedModel(DEFAULT_MODEL_ID)).toBe(true);
    for (const id of ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"]) {
      expect(isAllowedModel(id)).toBe(true);
    }
    expect(new Set(CLAUDE_MODELS.map((m) => m.id)).size).toBe(CLAUDE_MODELS.length);
  });

  it("falls back to the default for unknown, missing or non-string values", () => {
    for (const stored of [undefined, null, "", "gpt-4o", "claude-3-opus", 42]) {
      expect(resolveModel(stored).id).toBe(DEFAULT_MODEL_ID);
    }
    expect(resolveModel("claude-sonnet-5-5").id).toBe("claude-sonnet-5-5");
  });

  it("accepts temperatures from 0 to 1 only", () => {
    expect(isValidTemperature(0)).toBe(true);
    expect(isValidTemperature(0.7)).toBe(true);
    expect(isValidTemperature(1)).toBe(true);
    expect(isValidTemperature(-0.1)).toBe(false);
    expect(isValidTemperature(1.5)).toBe(false);
    expect(isValidTemperature(Number.NaN)).toBe(false);
  });
});

describe("prepareMessagesBody", () => {
  const base = { max_tokens: 800, temperature: 0.7, top_p: 0.9, messages: [] };

  it("drops sampling params and asks for low effort on the 5.x models", () => {
    const out = prepareMessagesBody({ ...base, model: "claude-opus-5-5" });
    expect(out).not.toHaveProperty("temperature");
    expect(out).not.toHaveProperty("top_p");
    expect(out.output_config).toEqual({ effort: "low" });
    expect(out.max_tokens).toBe(800);
  });

  it("leaves Haiku 4.5 and unknown models unchanged", () => {
    const haiku = { ...base, model: "claude-haiku-4-5" };
    expect(prepareMessagesBody(haiku)).toEqual(haiku);
    const other = { ...base, model: "something-else" };
    expect(prepareMessagesBody(other)).toBe(other);
  });

  it("keeps an output_config the caller set", () => {
    const out = prepareMessagesBody({ ...base, model: "claude-haiku-5-5", output_config: { effort: "high" } });
    expect(out.output_config).toEqual({ effort: "high" });
  });
});

describe("modelAwareFetch", () => {
  it("rewrites JSON bodies and passes everything else through", async () => {
    const base = vi.fn(async () => new Response("{}"));
    const f = modelAwareFetch(base);
    await f("https://api.example/v1/messages", { method: "POST", body: JSON.stringify({ model: "claude-sonnet-5-5", temperature: 0 }) });
    expect(JSON.parse(base.mock.calls[0][1].body)).toEqual({ model: "claude-sonnet-5-5", output_config: { effort: "low" } });
    await f("https://api.example/x", { body: "not json" });
    expect(base.mock.calls[1][1].body).toBe("not json");
    await f("https://api.example/x");
    expect(base.mock.calls[2][1]).toBeUndefined();
  });
});

describe("providerStatus", () => {
  it("reports configured providers from env var presence and the active embedder", () => {
    const none = providerStatus({});
    expect(none.embeddingProvider).toBeNull();
    expect(none.providers.every((p) => !p.configured && !p.active)).toBe(true);

    const both = providerStatus({ ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "b", VOYAGE_API_KEY: "c" });
    expect(both.embeddingProvider).toBe("openai");
    const byId = Object.fromEntries(both.providers.map((p) => [p.id, p]));
    expect(byId.anthropic.configured).toBe(true);
    expect(byId.openai.active).toBe(true);
    expect(byId.voyage).toMatchObject({ configured: true, active: false, envVars: ["VOYAGE_API_KEY"] });

    expect(providerStatus({ VOYAGE_API_KEY: "c" }).embeddingProvider).toBe("voyage");
  });

  it("never returns a key value", () => {
    const out = JSON.stringify(providerStatus({ ANTHROPIC_API_KEY: "sk-secret-value", OPENAI_API_KEY: "sk-other" }));
    expect(out).not.toContain("sk-secret-value");
    expect(out).not.toContain("sk-other");
  });
});

describe("summarizeUsage", () => {
  const today = 20261202;
  const rows = [
    { day: 20261202, userId: "u1", bucket: "chat", requests: 3, inputTokens: 100, outputTokens: 50 },
    { day: 20261201, userId: "u1", bucket: "chat", requests: 2, inputTokens: 10, outputTokens: 5 },
    { day: 20261202, userId: "u2", bucket: "generate", requests: 7 },
    { day: 20261130, userId: "u2", bucket: "chat", requests: 99 }, // last month
    { day: 20261202, userId: "u2", bucket: "unknown", requests: 5 },
  ];

  it("totals today and this month and sorts members by monthly requests", () => {
    const { totals, perUser } = summarizeUsage(rows, today, 20261201);
    expect(totals.today.chat).toEqual({ requests: 3, inputTokens: 100, outputTokens: 50 });
    expect(totals.month.chat).toEqual({ requests: 5, inputTokens: 110, outputTokens: 55 });
    expect(totals.today.generate.requests).toBe(7);
    expect(perUser.map((u) => u.userId)).toEqual(["u2", "u1"]);
    expect(perUser[1].today.chat.requests).toBe(3);
  });
});
