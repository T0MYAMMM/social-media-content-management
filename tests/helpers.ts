import type { FetchLike } from "../convex/lib/metaGraph";

export type Call = { url: string; method: string; body: URLSearchParams | null };

type Reply = { status?: number; body: unknown } | Error;

/** Mock fetch: answers requests in order of the first matching route. */
export function mockFetch(routes: { match: (c: Call) => boolean; replies: Reply[] }[]) {
  const calls: Call[] = [];
  const fetchFn: FetchLike = async (url, init) => {
    const method = init?.method ?? "GET";
    const raw = init?.body;
    const call: Call = { url, method, body: typeof raw === "string" ? new URLSearchParams(raw) : null };
    calls.push(call);
    const route = routes.find((r) => r.match(call));
    if (!route) throw new Error(`Unmocked request: ${method} ${url}`);
    const reply = route.replies.length > 1 ? route.replies.shift()! : route.replies[0];
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { fetchFn, calls };
}

export const path = (c: Call) => new URL(c.url).pathname;
export const noSleep = async () => {};
