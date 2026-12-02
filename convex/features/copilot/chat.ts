"use node";

import { v } from "convex/values";
import { action } from "../../_generated/server";
import { api, internal } from "../../_generated/api";
import { requireRoleInAction } from "../../lib/auth";
import { getEmbeddingProvider } from "../../lib/embeddingProvider";
import { rateLimitNotice } from "../../lib/rateLimit";
import { modelAwareFetch, resolveModel } from "../../lib/aiModels";
import { CONTEXT_SYSTEM_NOTE, renderContextBlock } from "../../lib/promptContext";
import { CHAT_MAX_TOKENS, MAX_PROMPT_CHARS, trimHistory } from "../../lib/aiLimits";

type ChatResult =
  | { ok: true; text: string; sources: string[] }
  | { ok: false; notice: string };

type HistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

function buildSystemPrompt(
  profile: Record<string, unknown> | null,
  hasContext: boolean,
  overlay?: string,
): string {
  const lines: string[] = [
    "You are Cadence Copilot, an expert social content strategist for Instagram and Threads.",
    "You help plan, write, and refine on-brand content. Be concrete, practical, and concise.",
  ];

  if (profile) {
    const p = profile as {
      brandName?: string;
      voice?: string;
      tone?: string;
      audience?: string;
      goals?: string;
      pillars?: string[];
      dos?: string[];
      donts?: string[];
    };
    const brand: string[] = [];
    if (p.brandName) brand.push(`Brand: ${p.brandName}`);
    if (p.voice) brand.push(`Voice: ${p.voice}`);
    if (p.tone) brand.push(`Tone: ${p.tone}`);
    if (p.audience) brand.push(`Audience: ${p.audience}`);
    if (p.goals) brand.push(`Goals: ${p.goals}`);
    if (p.pillars?.length) brand.push(`Content pillars: ${p.pillars.join(", ")}`);
    if (p.dos?.length) brand.push(`Do: ${p.dos.join("; ")}`);
    if (p.donts?.length) brand.push(`Don't: ${p.donts.join("; ")}`);
    if (brand.length) {
      lines.push("", "Brand profile:", ...brand);
    }
  }

  if (hasContext) {
    lines.push("", CONTEXT_SYSTEM_NOTE);
  }

  if (overlay) {
    lines.push("", overlay);
  }

  return lines.join("\n");
}

/** Cadence Copilot chat: optional RAG grounding + Anthropic generation. Key-guarded. */
export const chat = action({
  args: {
    sessionId: v.optional(v.id("copilotSessions")),
    prompt: v.string(),
    history: v.optional(
      v.array(
        v.object({
          role: v.union(v.literal("user"), v.literal("assistant")),
          content: v.string(),
        }),
      ),
    ),
  },
  handler: async (ctx, { sessionId, prompt, history }): Promise<ChatResult> => {
    const { userId } = await requireRoleInAction(ctx, "editor");
    if (!prompt.trim()) return { ok: false, notice: "Please enter a message." };
    if (prompt.length > MAX_PROMPT_CHARS) {
      return {
        ok: false,
        notice: `Message is too long (max ${MAX_PROMPT_CHARS} characters). Please shorten it.`,
      };
    }
    const limit = await ctx.runMutation(internal.copilot.takeRateLimit, {
      userId,
      bucket: "chat",
    });
    if (!limit.ok) return { ok: false, notice: rateLimitNotice(limit.retryAfterSec) };

    const aiConfig = await ctx.runQuery(api.aiConfig.get, {});
    const profile = await ctx.runQuery(api.brandProfile.get, {});

    const retrievalEnabled = aiConfig?.retrievalEnabled ?? true;

    let chunks: { id: string; sourceType: string; text: string }[] = [];
    if (retrievalEnabled && getEmbeddingProvider()) {
      try {
        const res = await ctx.runAction(internal.features.copilot.retrieve.retrieve, {
          query: prompt,
          k: 6,
        });
        if (res.ok) {
          chunks = res.chunks.map((c) => ({ id: c.id, sourceType: c.sourceType, text: c.text }));
        }
      } catch {
        // Retrieval failure is non-fatal — proceed without grounding.
      }
    }

    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) {
      return {
        ok: false,
        notice:
          "AI is not configured. Set ANTHROPIC_API_KEY on the Convex deployment.",
      };
    }

    const system = buildSystemPrompt(profile, chunks.length > 0, aiConfig?.systemOverlay);

    const { generateText } = await import("ai");
    const { createAnthropic } = await import("@ai-sdk/anthropic");
    // modelAwareFetch drops request params the chosen model rejects (lib/aiModels.ts).
    const anthropic = createAnthropic({ apiKey: key, fetch: modelAwareFetch(fetch) });
    const model = resolveModel(aiConfig?.model);

    // Retrieved chunks ride in the user turn (delimited), not the system prompt.
    const contextBlock = renderContextBlock(chunks);
    const messages: HistoryMessage[] = [
      ...trimHistory(history),
      {
        role: "user" as const,
        content: contextBlock ? `${contextBlock}\n\n${prompt}` : prompt,
      },
    ];

    let text: string;
    let usage: { promptTokens: number; completionTokens: number };
    try {
      const result = await generateText({
        model: anthropic(model.id),
        system,
        messages,
        maxTokens: CHAT_MAX_TOKENS,
        temperature: model.samplingParams ? (aiConfig?.temperature ?? 0.7) : undefined,
      });
      text = result.text;
      usage = result.usage;
    } catch (err) {
      return { ok: false, notice: `AI request failed: ${String(err)}` };
    }
    try {
      await ctx.runMutation(internal.copilot.recordTokens, {
        userId,
        bucket: "chat",
        inputTokens: usage.promptTokens,
        outputTokens: usage.completionTokens,
      });
    } catch {
      // Usage counting must never cost the user their reply.
    }

    if (sessionId) {
      await ctx.runMutation(api.copilot.addMessage, {
        sessionId,
        role: "user",
        content: prompt,
      });
      await ctx.runMutation(api.copilot.addMessage, {
        sessionId,
        role: "assistant",
        content: text,
        sources: chunks.map((c) => c.id),
      });
    }

    return { ok: true, text, sources: chunks.map((c) => c.id) };
  },
});
