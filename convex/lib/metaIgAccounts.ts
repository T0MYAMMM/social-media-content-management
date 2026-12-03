// Finding the Instagram professional account(s) a Facebook Login user token
// can act on, and checking the publish permissions were granted. Plain
// functions taking `fetch` so they can be tested with a mock.
//
// `/me/accounts` lists the Pages the user manages directly. A Page owned
// through a Meta Business portfolio is missing there unless the app asks for
// `business_management`, which Cadence does not. The Pages and Instagram
// accounts the user ticked in the Login dialog still show up in the token's
// `granular_scopes` (debug_token), so that is the fallback.

import { graphBase, graphCall, MetaApiError, type FetchLike } from "./metaGraph";

/** Permissions Connect cannot work without (reading the account and publishing). */
export const IG_REQUIRED_PERMISSIONS = ["instagram_basic", "instagram_content_publish"];

// Shown to the user as is; translated in lib/i18n/server-messages.ts, so change both together.
export const IG_PERMISSIONS_DECLINED_MESSAGE =
  "Cadence needs permission to publish to your Instagram account. Connect again and allow every permission Meta asks for, including publishing.";
export const IG_NO_SELECTION_MESSAGE =
  "Meta did not share any Facebook Page or Instagram account with Cadence. Connect again and pick your Page and Instagram account in the Meta dialog.";
export const IG_NOT_LINKED_MESSAGE =
  "None of the Facebook Pages you shared has an Instagram professional account linked. Link your Instagram account to the Page, then connect again.";

export type IgAccount = { id: string; username?: string };

const PAGE_SCOPES = ["pages_show_list", "pages_read_engagement"];

const get = <T>(fetchFn: FetchLike, path: string, params: Record<string, string>): Promise<T> =>
  graphCall<T>(fetchFn, `${graphBase()}/${path}?${new URLSearchParams(params).toString()}`, undefined);

/**
 * Throws when instagram_basic or instagram_content_publish is declined or
 * missing. A temporary failure of the check itself does not block the connect.
 */
export async function assertIgPermissions(fetchFn: FetchLike, token: string): Promise<void> {
  let res: { data?: { permission?: string; status?: string }[] };
  try {
    res = await get(fetchFn, "me/permissions", { access_token: token });
  } catch (err) {
    if (err instanceof MetaApiError && err.kind === "transient") return;
    throw err;
  }
  const granted = new Set((res.data ?? []).filter((p) => p.status === "granted").map((p) => p.permission));
  if (IG_REQUIRED_PERMISSIONS.some((p) => !granted.has(p))) {
    throw new MetaApiError("auth", IG_PERMISSIONS_DECLINED_MESSAGE, { guidance: true });
  }
}

/** Pages from `/me/accounts` and the Instagram accounts linked to them. */
async function accountsFromPages(fetchFn: FetchLike, token: string): Promise<{ pageCount: number; linked: IgAccount[] }> {
  const res = await get<{ data?: { instagram_business_account?: IgAccount }[] }>(fetchFn, "me/accounts", {
    fields: "id,name,instagram_business_account{id,username}",
    access_token: token,
  });
  const pages = res.data ?? [];
  return {
    pageCount: pages.length,
    linked: pages.map((pg) => pg.instagram_business_account).filter((a): a is IgAccount => !!a?.id),
  };
}

type GranularScope = { scope?: unknown; target_ids?: unknown };

/**
 * The Instagram and Page ids the user picked in the Login dialog (from the
 * token's granular scopes). A failed or malformed debug_token answer counts as
 * "nothing picked", so the user still gets the guidance message.
 */
async function grantedTargets(
  fetchFn: FetchLike,
  p: { token: string; appId: string; appSecret: string },
): Promise<{ igIds: string[]; pageIds: string[] }> {
  let scopes: GranularScope[] = [];
  try {
    const res = await get<{ data?: { granular_scopes?: unknown } }>(fetchFn, "debug_token", {
      input_token: p.token,
      access_token: `${p.appId}|${p.appSecret}`,
    });
    const raw = res?.data?.granular_scopes;
    if (Array.isArray(raw)) scopes = raw as GranularScope[];
  } catch (err) {
    if (!(err instanceof MetaApiError)) throw err;
  }
  const targetsOf = (names: string[]) => [
    ...new Set(
      scopes
        .filter((s) => typeof s?.scope === "string" && names.includes(s.scope) && Array.isArray(s.target_ids))
        .flatMap((s) => (s.target_ids as unknown[]).filter((id): id is string => typeof id === "string")),
    ),
  ];
  return { igIds: targetsOf(["instagram_basic"]), pageIds: targetsOf(PAGE_SCOPES) };
}

/** Graph codes for "this object does not exist or this token cannot read it". */
const UNREADABLE_CODES = new Set([100, 803]);

type Lookups = { found: IgAccount[]; tried: number; failed: number; lastError?: MetaApiError };

/** One lookup per target; an unreadable target is skipped (and remembered), other errors stop the connect. */
async function lookupEach(
  ids: string[],
  lookup: (id: string) => Promise<IgAccount | undefined>,
  acc: Lookups,
): Promise<void> {
  for (const id of ids) {
    acc.tried += 1;
    try {
      const account = await lookup(id);
      if (account?.id) acc.found.push(account);
    } catch (err) {
      if (!(err instanceof MetaApiError && err.code !== undefined && UNREADABLE_CODES.has(err.code))) throw err;
      acc.failed += 1;
      acc.lastError = err;
    }
  }
}

const igById = (fetchFn: FetchLike, token: string) => (id: string) =>
  get<IgAccount>(fetchFn, encodeURIComponent(id), { fields: "id,username", access_token: token });

const igByPage = (fetchFn: FetchLike, token: string) => async (pageId: string) =>
  (
    await get<{ instagram_business_account?: IgAccount }>(fetchFn, encodeURIComponent(pageId), {
      fields: "instagram_business_account{id,username}",
      access_token: token,
    })
  ).instagram_business_account;

function dedupeById(accounts: IgAccount[]): IgAccount[] {
  const seen = new Map<string, IgAccount>();
  for (const a of accounts) if (!seen.has(a.id)) seen.set(a.id, a);
  return [...seen.values()];
}

/**
 * Every Instagram professional account the token can act on. Uses
 * `/me/accounts` first and the token's granular scopes when that finds none.
 * Throws IG_NO_SELECTION_MESSAGE when Meta shared no Page or Instagram account,
 * IG_NOT_LINKED_MESSAGE when Pages were shared but none has Instagram linked,
 * and the last lookup error when every shared Page/account was unreadable.
 */
export async function findIgAccounts(
  fetchFn: FetchLike,
  p: { token: string; appId: string; appSecret: string },
): Promise<IgAccount[]> {
  const fromPages = await accountsFromPages(fetchFn, p.token);
  if (fromPages.linked.length > 0) return dedupeById(fromPages.linked);

  const targets = await grantedTargets(fetchFn, p);
  const lookups: Lookups = { found: [], tried: 0, failed: 0 };
  await lookupEach(targets.igIds, igById(fetchFn, p.token), lookups);
  if (lookups.found.length === 0) await lookupEach(targets.pageIds, igByPage(fetchFn, p.token), lookups);

  const all = dedupeById(lookups.found);
  if (all.length > 0) return all;
  if (lookups.lastError && lookups.failed === lookups.tried) {
    const last = lookups.lastError;
    throw new MetaApiError(last.kind, `Could not read the Page or Instagram account you picked: ${last.message}`, {
      status: last.status,
      code: last.code,
      cause: last,
    });
  }
  const sharedAnything = fromPages.pageCount > 0 || targets.igIds.length > 0 || targets.pageIds.length > 0;
  throw new MetaApiError("invalid", sharedAnything ? IG_NOT_LINKED_MESSAGE : IG_NO_SELECTION_MESSAGE, {
    guidance: true,
  });
}
