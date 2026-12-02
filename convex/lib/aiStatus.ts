// AI config page data. Pure (no Convex imports), tested in tests/ai-models.test.ts.
//   providerStatus - which AI providers the code uses and whether their key is
//                    set (env var presence only; values are never read out)
//   summarizeUsage - per-user request and token counts from aiUsage rows

import { getEmbeddingProvider, type EmbeddingProvider } from "./embeddingProvider";

type Env = Record<string, string | undefined>;

export type ProviderStatus = {
  id: "anthropic" | EmbeddingProvider;
  label: string;
  /** What Cadence uses it for. */
  purpose: "generation" | "embeddings";
  /** Model the code calls (generation: see aiConfig for the active one). */
  model: string | null;
  envVars: string[];
  configured: boolean;
  /** Embeddings: the provider retrieval uses now (OpenAI wins when both are set). */
  active: boolean;
};

/** Embedding models used by features/copilot/embeddings.ts. */
export const EMBEDDING_MODELS: Record<EmbeddingProvider, string> = {
  openai: "text-embedding-3-small",
  voyage: "voyage-3",
};

export function providerStatus(env: Env): { providers: ProviderStatus[]; embeddingProvider: EmbeddingProvider | null } {
  const embeddingProvider = getEmbeddingProvider(env);
  const anthropic = !!env.ANTHROPIC_API_KEY;
  return {
    embeddingProvider,
    providers: [
      { id: "anthropic", label: "Anthropic", purpose: "generation", model: null, envVars: ["ANTHROPIC_API_KEY"], configured: anthropic, active: anthropic },
      { id: "openai", label: "OpenAI", purpose: "embeddings", model: EMBEDDING_MODELS.openai, envVars: ["OPENAI_API_KEY"], configured: !!env.OPENAI_API_KEY, active: embeddingProvider === "openai" },
      { id: "voyage", label: "Voyage AI", purpose: "embeddings", model: EMBEDDING_MODELS.voyage, envVars: ["VOYAGE_API_KEY"], configured: !!env.VOYAGE_API_KEY, active: embeddingProvider === "voyage" },
    ],
  };
}

export const USAGE_BUCKETS = ["chat", "generate", "reindex"] as const;
export type UsageBucket = (typeof USAGE_BUCKETS)[number];

export type UsageRow = {
  day: number;
  userId: string;
  bucket: string;
  requests: number;
  inputTokens?: number;
  outputTokens?: number;
};

export type UsageCounts = { requests: number; inputTokens: number; outputTokens: number };
export type UsagePeriod = Record<UsageBucket, UsageCounts>;

const zero = (): UsageCounts => ({ requests: 0, inputTokens: 0, outputTokens: 0 });
const emptyPeriod = (): UsagePeriod => ({ chat: zero(), generate: zero(), reindex: zero() });

function add(period: UsagePeriod, row: UsageRow): void {
  if (!(USAGE_BUCKETS as readonly string[]).includes(row.bucket)) return;
  const c = period[row.bucket as UsageBucket];
  c.requests += row.requests;
  c.inputTokens += row.inputTokens ?? 0;
  c.outputTokens += row.outputTokens ?? 0;
}

/**
 * Today's and this month's counts, for the workspace and per user (busiest
 * first). `rows` are the month's rows; days before `monthStartDay` are ignored.
 */
export function summarizeUsage(rows: UsageRow[], today: number, monthStartDay: number) {
  const totals = { today: emptyPeriod(), month: emptyPeriod() };
  const users = new Map<string, { today: UsagePeriod; month: UsagePeriod }>();
  for (const row of rows) {
    if (row.day < monthStartDay || row.day > today) continue;
    let u = users.get(row.userId);
    if (!u) users.set(row.userId, (u = { today: emptyPeriod(), month: emptyPeriod() }));
    add(totals.month, row);
    add(u.month, row);
    if (row.day === today) {
      add(totals.today, row);
      add(u.today, row);
    }
  }
  const monthRequests = (p: UsagePeriod) => USAGE_BUCKETS.reduce((n, b) => n + p[b].requests, 0);
  const perUser = [...users.entries()]
    .map(([userId, u]) => ({ userId, ...u }))
    .sort((a, b) => monthRequests(b.month) - monthRequests(a.month));
  return { totals, perUser };
}
