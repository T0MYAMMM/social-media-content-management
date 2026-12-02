"use client";

import * as React from "react";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { logError } from "@/lib/shared/error";
import type { Id } from "@/convex/_generated/dataModel";
import type {
  Action,
  AiConfig,
  AnalyticsSnapshot,
  BrandProfile,
  ContentIdea,
  ContentItem,
  MediaAsset,
  PostMetric,
  SocialAccount,
  State,
} from "./types";
import { errorMessage } from "./errors";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/provider";

// Convex-backed store. `state` is assembled from live Convex queries; `dispatch`
// routes each action to the matching Convex mutation. id mapping: frontend keys
// by `id` (string), Convex by `_id`. On read we map `_id` -> `id`. On upsert we
// pass `id` only when it's a known Convex id (existing row); a fresh nid inserts.
//
// `dispatch` never rejects: a server error is shown as a toast and it resolves
// to false. `perform` rejects with the server error instead, for callers that
// must stop on failure and report it themselves (e.g. save-before-publish).

type Ctx = {
  state: State;
  dispatch: (a: Action) => Promise<boolean>;
  perform: (a: Action) => Promise<void>;
  ready: boolean;
  progress: number;
};
const StoreCtx = React.createContext<Ctx | null>(null);

// Convex system fields are dropped on read: state objects are sent back to
// upsert mutations, whose validators reject unknown fields (`_id`, `_creationTime`).
const toClient = (r: Record<string, unknown>): Record<string, unknown> => {
  const { _id, _creationTime, ...rest } = r;
  void _creationTime;
  return { ...rest, id: _id };
};

/** Convex rows as client objects (`_id` becomes `id`). Also used by views that page their own queries. */
export const withId = <T,>(rows: ReadonlyArray<Record<string, unknown>> | undefined): T[] =>
  ((rows ?? []) as Array<Record<string, unknown>>).map(toClient) as T[];

/**
 * True for a Convex id, false for a fresh client id from `nid` ("idea-x1y2z3").
 * Tables the store does not load in full (they are paged by their views) use
 * this instead of the loaded ids to tell an update from an insert.
 */
const isServerId = (id: string): boolean => !id.includes("-");

const oneWithId = <T,>(row: Record<string, unknown> | null | undefined): T | null =>
  row ? (toClient(row) as T) : null;

/** A copy of `obj` without `keys` (used to drop read-only fields before an upsert). */
function omit<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Omit<T, K> {
  const out = { ...obj };
  for (const k of keys) delete out[k];
  return out;
}

// Release fields on a content item are owned by the server's release machine.
const ITEM_READ_ONLY = [
  "createdAt",
  "permalink",
  "lastError",
  "attempts",
  "nextAttemptAt",
  "publishingStartedAt",
  "failureAmbiguous",
] as const;

/** Toast title key when a dispatched action fails; the server's reason goes in the description. */
const FAILURE_TITLE: Record<Action["type"], keyof Dictionary["storeErrors"]> = {
  "account.upsert": "accountUpsert",
  "account.delete": "accountDelete",
  "account.setConnected": "accountSetConnected",
  "idea.upsert": "ideaUpsert",
  "idea.delete": "ideaDelete",
  "idea.setStatus": "ideaSetStatus",
  "item.upsert": "itemUpsert",
  "item.delete": "itemDelete",
  "item.setStage": "itemSetStage",
  "media.create": "mediaCreate",
  "media.upsert": "mediaUpsert",
  "media.delete": "mediaDelete",
  "interaction.upsert": "interactionUpsert",
  "interaction.setStatus": "interactionSetStatus",
  "interaction.delete": "interactionDelete",
  "brand.upsert": "brandUpsert",
  "ai.upsert": "aiUpsert",
};

function Provider({ children }: { children: React.ReactNode }) {
  const t = useT();
  const accounts = useQuery(api.accounts.list, {});
  const ideas = useQuery(api.ideas.list, {});
  const items = useQuery(api.content.list, {});
  const media = useQuery(api.media.list, {});
  const snapshots = useQuery(api.analytics.snapshots, {});
  const metrics = useQuery(api.analytics.metrics, {});
  const brand = useQuery(api.brandProfile.get, {});
  const aiConfig = useQuery(api.aiConfig.get, {});

  const queries = [accounts, ideas, items, media, snapshots, metrics, brand, aiConfig];
  const ready = queries.every((q) => q !== undefined);
  const progress = Math.round((queries.filter((q) => q !== undefined).length / queries.length) * 100);

  const state = React.useMemo<State>(
    () => ({
      accounts: withId<SocialAccount>(accounts),
      ideas: withId<ContentIdea>(ideas),
      items: withId<ContentItem>(items),
      media: withId<MediaAsset>(media),
      snapshots: withId<AnalyticsSnapshot>(snapshots),
      metrics: withId<PostMetric>(metrics),
      brand: oneWithId<BrandProfile>(brand),
      aiConfig: oneWithId<AiConfig>(aiConfig),
    }),
    [accounts, ideas, items, media, snapshots, metrics, brand, aiConfig],
  );

  // ---- mutations ----
  const mAccountUpsert = useMutation(api.accounts.upsert);
  const mAccountRemove = useMutation(api.accounts.remove);
  const mAccountConnected = useMutation(api.accounts.setConnected);
  const mIdeaUpsert = useMutation(api.ideas.upsert);
  const mIdeaRemove = useMutation(api.ideas.remove);
  const mIdeaStatus = useMutation(api.ideas.setStatus);
  const mItemUpsert = useMutation(api.content.upsert);
  const mItemRemove = useMutation(api.content.remove);
  const mItemStage = useMutation(api.content.setStage);
  const mMediaCreate = useMutation(api.media.create);
  const mMediaUpsert = useMutation(api.media.upsert);
  const mMediaRemove = useMutation(api.media.remove);
  const mInteractionUpsert = useMutation(api.interactions.upsert);
  const mInteractionStatus = useMutation(api.interactions.setStatus);
  const mInteractionRemove = useMutation(api.interactions.remove);
  const mBrandUpsert = useMutation(api.brandProfile.upsert);
  const mAiUpsert = useMutation(api.aiConfig.upsert);

  const knownIds = React.useMemo(
    () => ({
      accounts: new Set(state.accounts.map((a) => a.id)),
      ideas: new Set(state.ideas.map((i) => i.id)),
      items: new Set(state.items.map((i) => i.id)),
      media: new Set(state.media.map((m) => m.id)),
    }),
    [state],
  );

  const perform = React.useCallback(
    async (action: Action): Promise<void> => {
      switch (action.type) {
        case "account.upsert": {
          // Strip read-only server fields (token state comes from the redacted query).
          const { id, hasToken: _h, tokenExpiresAt: _e, platformUserId: _p, ...d } = action.account;
          await (knownIds.accounts.has(id)
            ? mAccountUpsert({ id: id as Id<"socialAccounts">, ...d })
            : mAccountUpsert(d));
          return;
        }
        case "account.delete":
          await mAccountRemove({ id: action.id as Id<"socialAccounts"> });
          return;
        case "account.setConnected":
          await mAccountConnected({ id: action.id as Id<"socialAccounts">, connected: action.connected });
          return;
        case "idea.upsert": {
          const { id, createdAt: _c, ...d } = action.idea;
          await (knownIds.ideas.has(id) ? mIdeaUpsert({ id: id as Id<"contentIdeas">, ...d }) : mIdeaUpsert(d));
          return;
        }
        case "idea.delete":
          await mIdeaRemove({ id: action.id as Id<"contentIdeas"> });
          return;
        case "idea.setStatus":
          await mIdeaStatus({ id: action.id as Id<"contentIdeas">, status: action.status });
          return;
        case "item.upsert": {
          const { id, ...d } = omit(action.item, ITEM_READ_ONLY);
          await (knownIds.items.has(id) ? mItemUpsert({ id: id as Id<"contentItems">, ...d }) : mItemUpsert(d));
          return;
        }
        case "item.delete":
          await mItemRemove({ id: action.id as Id<"contentItems"> });
          return;
        case "item.setStage":
          await mItemStage({ id: action.id as Id<"contentItems">, stage: action.stage });
          return;
        case "media.create": {
          const { id: _id, createdAt: _c, storageId, ...d } = action.asset;
          await mMediaCreate({ ...d, storageId: storageId as Id<"_storage"> | undefined });
          return;
        }
        case "media.upsert": {
          const { id, createdAt: _c, storageId, ...d } = action.asset;
          const base = { ...d, storageId: storageId as Id<"_storage"> | undefined };
          await (knownIds.media.has(id) ? mMediaUpsert({ id: id as Id<"mediaAssets">, ...base }) : mMediaUpsert(base));
          return;
        }
        case "media.delete":
          await mMediaRemove({ id: action.id as Id<"mediaAssets"> });
          return;
        case "interaction.upsert": {
          const { id, accountId, ...d } = action.interaction;
          const base = { ...d, accountId: accountId as Id<"socialAccounts"> | undefined };
          await (isServerId(id)
            ? mInteractionUpsert({ id: id as Id<"interactions">, ...base })
            : mInteractionUpsert(base));
          return;
        }
        case "interaction.setStatus":
          await mInteractionStatus({ id: action.id as Id<"interactions">, status: action.status });
          return;
        case "interaction.delete":
          await mInteractionRemove({ id: action.id as Id<"interactions"> });
          return;
        case "brand.upsert":
          await mBrandUpsert(action.patch);
          return;
        case "ai.upsert":
          await mAiUpsert(action.patch);
          return;
      }
    },
    [knownIds], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const dispatch = React.useCallback(
    async (action: Action): Promise<boolean> => {
      try {
        await perform(action);
        return true;
      } catch (e) {
        logError("store", e, { action: action.type });
        toast.error(t.storeErrors[FAILURE_TITLE[action.type]], { description: errorMessage(e, t) });
        return false;
      }
    },
    [perform, t],
  );

  const value = React.useMemo<Ctx>(
    () => ({ state, dispatch, perform, ready, progress }),
    [state, dispatch, perform, ready, progress],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

function useStore() {
  const c = React.useContext(StoreCtx);
  if (!c) throw new Error("useStore must be inside <StoreProvider>");
  return c;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  return <Provider>{children}</Provider>;
}

export { useStore };

// ---- Convenience derived selectors ----
export const useAccounts = () => useStore().state.accounts;
export const useIdeas = () => useStore().state.ideas;
export const useItems = () => useStore().state.items;
export const useMedia = () => useStore().state.media;
export const useSnapshots = () => useStore().state.snapshots;
export const useMetrics = () => useStore().state.metrics;
export const useBrand = () => useStore().state.brand;
export const useAiConfig = () => useStore().state.aiConfig;

export function useItemsByStage(stage: ContentItem["stage"]) {
  const { state } = useStore();
  return React.useMemo(() => state.items.filter((i) => i.stage === stage), [state.items, stage]);
}

export function useAccount(id: string | undefined) {
  return useStore().state.accounts.find((a) => a.id === id) ?? null;
}

// Re-export shared utils so existing imports keep working.
export { nid, slugify } from "@/components/templates/_shared/utils";
