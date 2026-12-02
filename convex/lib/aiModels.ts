// Claude models the copilot may use, and the request rules each one needs.
// Pure (no Convex imports), tested in tests/ai-models.test.ts. This is the one
// place to add or retire a model: aiConfig.upsert only accepts these ids, and
// chat / generate fall back to DEFAULT_MODEL when the stored one is unknown.

export type ModelTier = "fast" | "balanced" | "frontier";

export type ClaudeModel = {
  id: string;
  label: string;
  tier: ModelTier;
  /** Accepts temperature / top_p / top_k. The 5.x models reject them (HTTP 400). */
  samplingParams: boolean;
  /** Thinks by default; it shares max_tokens with the reply, so we ask for low effort. */
  thinkingByDefault: boolean;
};

export const CLAUDE_MODELS: readonly ClaudeModel[] = [
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", tier: "fast", samplingParams: true, thinkingByDefault: false },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", tier: "fast", samplingParams: false, thinkingByDefault: true },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", tier: "balanced", samplingParams: false, thinkingByDefault: true },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", tier: "frontier", samplingParams: false, thinkingByDefault: true },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", tier: "frontier", samplingParams: false, thinkingByDefault: true },
];

/** The model the copilot used before it was configurable. */
export const DEFAULT_MODEL_ID = "claude-haiku-4-5";

// Server messages (mapped in lib/i18n/server-messages.ts; change both together).
export const UNKNOWN_MODEL_MESSAGE = "Pick one of the listed models.";
export const TEMPERATURE_RANGE_MESSAGE = "Temperature must be between 0 and 1.";

export function findModel(id: unknown): ClaudeModel | undefined {
  return typeof id === "string" ? CLAUDE_MODELS.find((m) => m.id === id) : undefined;
}

export function isAllowedModel(id: unknown): id is string {
  return findModel(id) !== undefined;
}

/** The stored model when it is on the list, else the default. */
export function resolveModel(stored: unknown): ClaudeModel {
  return findModel(stored) ?? findModel(DEFAULT_MODEL_ID)!;
}

export function isValidTemperature(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

const SAMPLING_PARAMS = ["temperature", "top_p", "top_k"] as const;

/**
 * Adjust a Messages API request body for its model: drop sampling params the
 * model rejects, and ask thinking models for low effort so the existing
 * max_tokens caps leave room for the reply. Unknown models pass unchanged.
 */
export function prepareMessagesBody(body: Record<string, unknown>): Record<string, unknown> {
  const model = findModel(body.model);
  if (!model) return body;
  const out: Record<string, unknown> = { ...body };
  if (!model.samplingParams) for (const p of SAMPLING_PARAMS) delete out[p];
  if (model.thinkingByDefault && out.output_config === undefined) out.output_config = { effort: "low" };
  return out;
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/**
 * A fetch for the Anthropic provider that applies prepareMessagesBody. The AI
 * SDK in use (ai 4.x) always sends `temperature`, which the 5.x models reject.
 */
export function modelAwareFetch(base: FetchLike): FetchLike {
  return (input, init) => {
    if (typeof init?.body !== "string") return base(input, init);
    let parsed: unknown;
    try {
      parsed = JSON.parse(init.body);
    } catch {
      return base(input, init);
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return base(input, init);
    return base(input, { ...init, body: JSON.stringify(prepareMessagesBody(parsed as Record<string, unknown>)) });
  };
}
