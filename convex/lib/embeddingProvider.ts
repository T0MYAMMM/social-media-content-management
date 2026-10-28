// Single source of truth for which embedding provider is active. The embedder
// (features/copilot/embeddings.ts) and every "is retrieval available?" check
// (chat, generate) must go through this so they can never disagree.
// OpenAI is preferred; Voyage is the fallback. Only call from actions (env).

export type EmbeddingProvider = "openai" | "voyage";

/** The configured embedding provider, or null when no key is set. */
export function getEmbeddingProvider(): EmbeddingProvider | null {
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.VOYAGE_API_KEY) return "voyage";
  return null;
}
