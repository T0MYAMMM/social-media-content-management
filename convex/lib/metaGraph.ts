// Shared plumbing for the Meta Graph (Instagram) and Threads HTTP helpers.
// Everything here is plain TypeScript with no Convex imports so it can be unit
// tested with a mocked `fetch`.

/** Graph API version used for Instagram + OAuth calls. Bump in one place. */
export const GRAPH_VERSION = "v23.0";
export const DEFAULT_GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
export const DEFAULT_THREADS_BASE = "https://graph.threads.net/v1.0";
export const FB_OAUTH_DIALOG = `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`;
export const THREADS_OAUTH_DIALOG = "https://threads.net/oauth/authorize";

function baseFromEnv(name: string, fallback: string): string {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  if (!/^https?:\/\/[^\s]+$/i.test(raw)) throw new Error(`${name} must be an http(s) URL.`);
  return raw.replace(/\/+$/, "");
}

/**
 * Graph API base (including version). Override with META_GRAPH_BASE_URL to point
 * at a sandbox / scripts/dev/fake-meta.mjs. Read per call so env changes apply at once.
 */
export const graphBase = (): string => baseFromEnv("META_GRAPH_BASE_URL", DEFAULT_GRAPH_BASE);

/** Threads API base (including version). Override with THREADS_GRAPH_BASE_URL. */
export const threadsBase = (): string => baseFromEnv("THREADS_GRAPH_BASE_URL", DEFAULT_THREADS_BASE);

/** Threads host without the version path: the OAuth token endpoint lives there. */
export const threadsOrigin = (): string => new URL(threadsBase()).origin;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type MetaErrorKind =
  | "rate_limit" // back off and retry
  | "transient" // 5xx / network before anything was created — retry
  | "auth" // token expired / revoked / missing permission — reconnect
  | "invalid" // bad request (media rejected, caption too long, ...)
  | "container_error" // the platform rejected the media container
  | "ambiguous"; // the publish call may or may not have gone through

/** Error raised by the platform helpers. `retryable` drives the status machine. */
export class MetaApiError extends Error {
  readonly kind: MetaErrorKind;
  readonly retryable: boolean;
  readonly status?: number;
  readonly code?: number;
  /** The message tells the user what to do; show it as is (it has a client translation). */
  readonly guidance: boolean;

  constructor(
    kind: MetaErrorKind,
    message: string,
    opts: { status?: number; code?: number; guidance?: boolean; cause?: unknown } = {},
  ) {
    super(message, opts.cause === undefined ? undefined : { cause: opts.cause });
    this.name = "MetaApiError";
    this.kind = kind;
    this.retryable = kind === "rate_limit" || kind === "transient";
    this.status = opts.status;
    this.code = opts.code;
    this.guidance = opts.guidance ?? false;
  }
}

/** Remove anything that looks like a token from text that may be logged/stored. */
export function redactSecrets(text: string): string {
  return text
    .replace(/(access_token|input_token|client_secret|fb_exchange_token|th_exchange_token)=[^&\s"']+/gi, "$1=[redacted]")
    .replace(/("(?:access_token|input_token|client_secret)"\s*:\s*")[^"]+"/gi, '$1[redacted]"');
}

type GraphErrorBody = {
  error?: {
    message?: string;
    code?: number;
    error_subcode?: number;
    is_transient?: boolean;
    error_user_msg?: string;
  };
};

const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80001, 80002, 80003, 80004, 80006, 80008]);
const AUTH_CODES = new Set([102, 190]);

/** Map an HTTP status + (parsed) error body to a typed error. */
export function classifyMetaError(status: number, body: unknown): MetaApiError {
  const err = (body as GraphErrorBody | undefined)?.error;
  const code = err?.code;
  const message = redactSecrets(
    (err?.error_user_msg || err?.message || `HTTP ${status}`).slice(0, 300),
  );
  const opts = { status, code };

  if (status === 429 || (code !== undefined && RATE_LIMIT_CODES.has(code))) {
    return new MetaApiError("rate_limit", `Rate limited by the platform: ${message}`, opts);
  }
  if (status === 401 || (code !== undefined && (AUTH_CODES.has(code) || code === 10 || (code >= 200 && code <= 299)))) {
    return new MetaApiError("auth", `Authorization problem. Reconnect the account: ${message}`, opts);
  }
  if (err?.is_transient || status >= 500) {
    return new MetaApiError("transient", `Platform error: ${message}`, opts);
  }
  return new MetaApiError("invalid", message, opts);
}

export type CallOptions = {
  /** When true a network failure / 5xx is reported as `ambiguous` (request may have been applied). */
  mutating?: boolean;
};

/** Call a Graph endpoint and return parsed JSON, or throw a typed MetaApiError. */
export async function graphCall<T>(
  fetchFn: FetchLike,
  url: string,
  init: RequestInit | undefined,
  opts: CallOptions = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(url, init);
  } catch (e) {
    const msg = redactSecrets(e instanceof Error ? e.message : String(e));
    if (opts.mutating) {
      throw new MetaApiError("ambiguous", `Network error during publish. Verify on the platform before retrying: ${msg}`);
    }
    throw new MetaApiError("transient", `Network error: ${msg}`);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }
  if (!res.ok) {
    const err = classifyMetaError(res.status, body);
    if (opts.mutating && err.kind === "transient") {
      throw new MetaApiError(
        "ambiguous",
        `Platform error during publish. Verify on the platform before retrying: ${err.message}`,
        { status: err.status, code: err.code },
      );
    }
    throw err;
  }
  return body as T;
}

// ---------------------------------------------------------------------------
// Insights reads (sync)
// ---------------------------------------------------------------------------

export type InsightRow = { name: string; values?: { value: number }[]; total_value?: { value: number } };

export const insightValue = (rows: InsightRow[] | undefined, name: string): number => {
  const row = rows?.find((r) => r.name === name);
  return row?.total_value?.value ?? row?.values?.[row.values.length - 1]?.value ?? 0;
};

/**
 * Graph error code an insights edge answers with (HTTP 400, "(#100) ...") when
 * the object has no insights for the requested metrics, e.g. a media type that
 * does not support them. That is a real "no data", not a failed call.
 */
export const INSIGHTS_UNAVAILABLE_CODE = 100;

export const isInsightsUnavailable = (err: unknown): boolean =>
  err instanceof MetaApiError && err.kind === "invalid" && err.code === INSIGHTS_UNAVAILABLE_CODE;

/**
 * GET an insights edge. Only "insights unavailable" (#100) reads as empty; auth,
 * rate-limit and every other error propagate as MetaApiError so the sync stops
 * before writing anything (never overwrite stored metrics with zeros).
 */
export async function fetchInsightRows(fetchFn: FetchLike, url: string): Promise<InsightRow[]> {
  try {
    const res = await graphCall<{ data?: InsightRow[] }>(fetchFn, url, undefined);
    return res.data ?? [];
  } catch (err) {
    if (isInsightsUnavailable(err)) return [];
    throw err;
  }
}

/** Form-encoded POST init (tokens go in the body, never the URL). */
export function formPost(params: Record<string, string | undefined>): RequestInit {
  const body = new URLSearchParams();
  for (const [k, val] of Object.entries(params)) if (val !== undefined) body.set(k, val);
  return {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  };
}

export type Sleep = (ms: number) => Promise<void>;
export const realSleep: Sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export type PollOptions = { sleep?: Sleep; intervalMs?: number; maxPolls?: number };
export const DEFAULT_POLL: Required<PollOptions> = { sleep: realSleep, intervalMs: 3000, maxPolls: 20 };

/** Poll a media container until it is FINISHED. Throws on ERROR/EXPIRED/timeout. */
export async function waitForContainer(
  fetchFn: FetchLike,
  baseUrl: string,
  containerId: string,
  token: string,
  fields: string,
  poll: PollOptions = {},
): Promise<void> {
  const { sleep, intervalMs, maxPolls } = { ...DEFAULT_POLL, ...poll };
  for (let i = 0; i < maxPolls; i++) {
    const q = new URLSearchParams({ fields, access_token: token });
    // IG answers with `status_code` (enum); Threads answers with `status` (enum).
    const res = await graphCall<{ status_code?: string; status?: string; error_message?: string }>(
      fetchFn,
      `${baseUrl}/${containerId}?${q.toString()}`,
      undefined,
    );
    const code = res.status_code ?? res.status;
    if (code === "FINISHED" || code === "PUBLISHED") return;
    if (code === "ERROR" || code === "EXPIRED") {
      const detail = res.error_message ?? (res.status_code ? res.status : undefined);
      throw new MetaApiError(
        "container_error",
        `Media container ${code.toLowerCase()}${detail ? `: ${redactSecrets(String(detail)).slice(0, 200)}` : ""}`,
      );
    }
    await sleep(intervalMs);
  }
  throw new MetaApiError("transient", "Media container was not ready in time");
}
