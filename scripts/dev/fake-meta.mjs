#!/usr/bin/env node
// Tiny emulator of the Meta Graph (Instagram) and Threads endpoints that the
// publish helpers call, for local end-to-end testing without a Meta app.
//
//   node scripts/dev/fake-meta.mjs                  # listens on 127.0.0.1:4010
//   FAKE_META_PORT=4020 FAKE_META_FAIL=publish node scripts/dev/fake-meta.mjs
//
// Point the Convex deployment at it:
//   npx convex env set META_GRAPH_BASE_URL    http://127.0.0.1:4010/v23.0
//   npx convex env set THREADS_GRAPH_BASE_URL http://127.0.0.1:4010/v1.0
//
// Failure modes (env FAKE_META_FAIL, or switch at runtime with
// `curl -X POST 'http://127.0.0.1:4010/__fail?mode=publish'`, `mode=none` to clear):
//   container  media container ends in ERROR (not retryable)
//   publish    media_publish / threads_publish rejected with HTTP 400 (not retryable)
//   ratelimit  container creation answers with Graph error code 4 (retryable)
//   ambiguous  media_publish / threads_publish DOES publish (it shows up in
//              /__state) but answers HTTP 500, so the client cannot tell it went
//              out. Cadence must flag the item as ambiguous and never auto-retry.
//   noaccounts /me/accounts answers with no Pages (a business-owned Page), so
//              Connect finds the Instagram account through debug_token.
//   quota      the publishing-limit endpoints answer HTTP 500 (publishing still works)
//
// Inspect what was "published": GET /__state. Nothing is persisted; no secrets are
// logged (tokens are shown as [redacted]). Never use against real tokens.

import http from "node:http";

const PORT = Number(process.env.FAKE_META_PORT ?? 4010);
const HOST = process.env.FAKE_META_HOST ?? "127.0.0.1";
const IG_VERSION = process.env.FAKE_META_IG_VERSION ?? "v23.0";
const THREADS_VERSION = process.env.FAKE_META_THREADS_VERSION ?? "v1.0";
const MODES = new Set(["none", "container", "publish", "ratelimit", "ambiguous", "noaccounts", "quota"]);
// Container polls that answer IN_PROGRESS before FINISHED (exercises the poll loop).
const POLLS_BEFORE_FINISHED = Number(process.env.FAKE_META_POLLS ?? 1);

// Publishing limits per 24 hours; lower them to see the meter fill up.
const QUOTA = {
  instagram: Number(process.env.FAKE_META_IG_QUOTA ?? 50),
  threads: Number(process.env.FAKE_META_THREADS_QUOTA ?? 250),
};

let failMode = MODES.has(process.env.FAKE_META_FAIL ?? "") ? process.env.FAKE_META_FAIL : "none";
let seq = 100;
const FAKE_PAGE_ID = "1";
const FAKE_IG = { id: "17841400000000001", username: "fake.ig" };
/** id -> record. kind: container | media */
const objects = new Map();
const published = [];

// BigInt: ids are > 2^53, plain numbers would round and collide.
const nextId = () => String(17_900_000_000_000_000n + BigInt(++seq));
const json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const graphError = (res, status, code, message, extra = {}) =>
  json(res, status, { error: { message, type: "OAuthException", code, fbtrace_id: "FAKE", ...extra } });

async function readParams(req, url) {
  const params = new URLSearchParams(url.search);
  if (req.method === "POST") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    if (raw) {
      const type = req.headers["content-type"] ?? "";
      if (type.includes("json")) {
        for (const [k, v] of Object.entries(JSON.parse(raw))) params.set(k, String(v));
      } else {
        for (const [k, v] of new URLSearchParams(raw)) params.set(k, v);
      }
    }
  }
  return params;
}

function log(req, url, params, status) {
  const shown = new URLSearchParams();
  for (const [k, v] of params) {
    shown.set(k, /token|secret|code/i.test(k) ? "[redacted]" : v.length > 60 ? `${v.slice(0, 57)}...` : v);
  }
  console.log(`${new Date().toISOString()} ${req.method} ${url.pathname} ${shown} -> ${status}`);
}

function createContainer(params, platform) {
  const id = nextId();
  objects.set(id, {
    kind: "container",
    platform,
    polls: 0,
    fields: Object.fromEntries([...params].filter(([k]) => !/token|secret/i.test(k))),
  });
  return id;
}

function handle(req, res, url, params) {
  const parts = url.pathname.split("/").filter(Boolean);

  // --- control endpoints -------------------------------------------------
  if (parts[0] === "__fail") {
    const mode = url.searchParams.get("mode") ?? "none";
    if (!MODES.has(mode)) return json(res, 400, { error: `mode must be one of ${[...MODES].join(", ")}` });
    failMode = mode;
    return json(res, 200, { failMode });
  }
  if (parts[0] === "__state") return json(res, 200, { failMode, published, containers: objects.size });

  // Threads' code -> short-lived token exchange lives at the host root (no version).
  if (req.method === "POST" && parts.length === 2 && parts[0] === "oauth" && parts[1] === "access_token") {
    return json(res, 200, { access_token: "FAKE_TH_SHORT_" + nextId(), user_id: "26000000000000001" });
  }

  const [version, ...rest] = parts;
  const platform = version === IG_VERSION ? "instagram" : version === THREADS_VERSION ? "threads" : null;
  if (!platform) return graphError(res, 404, 803, `Unknown path ${url.pathname}`);

  // --- OAuth (what Connect calls) ------------------------------------------
  if (platform === "instagram" && rest[0] === "oauth" && rest[1] === "access_token") {
    return json(res, 200, { access_token: "FAKE_IG_TOKEN_" + nextId(), token_type: "bearer", expires_in: 5_184_000 });
  }
  if (platform === "instagram" && rest[0] === "me" && rest[1] === "accounts") {
    if (failMode === "noaccounts") return json(res, 200, { data: [] });
    return json(res, 200, { data: [{ id: FAKE_PAGE_ID, name: "Fake Page", instagram_business_account: FAKE_IG }] });
  }
  if (platform === "instagram" && rest[0] === "me" && rest[1] === "permissions") {
    const granted = ["instagram_basic", "instagram_content_publish", "instagram_manage_insights", "pages_show_list"];
    return json(res, 200, { data: granted.map((permission) => ({ permission, status: "granted" })) });
  }
  if (platform === "threads" && rest[0] === "access_token" && rest.length === 1) {
    return json(res, 200, { access_token: "FAKE_TH_TOKEN_" + nextId(), token_type: "bearer", expires_in: 5_184_000 });
  }
  if (platform === "threads" && rest[0] === "me") return json(res, 200, { id: "26000000000000001", username: "fake.threads" });

  // --- everything below needs a token --------------------------------------
  const token = params.get("access_token");
  if (!token || token === "bad") return graphError(res, 401, 190, "Invalid OAuth access token.");

  const [target, action] = rest;
  const publishAction = platform === "instagram" ? "media_publish" : "threads_publish";
  const createAction = platform === "instagram" ? "media" : "threads";

  // POST /{user-id}/media | /threads  -> create container
  if (req.method === "POST" && action === createAction) {
    if (failMode === "ratelimit") {
      return graphError(res, 400, 4, "Application request limit reached", { is_transient: true });
    }
    if (platform === "instagram" && !params.get("image_url") && params.get("media_type") !== "CAROUSEL") {
      return graphError(res, 400, 100, "Invalid parameter: image_url is required");
    }
    return json(res, 200, { id: createContainer(params, platform) });
  }

  // POST /{user-id}/media_publish | /threads_publish
  if (req.method === "POST" && action === publishAction) {
    const container = objects.get(params.get("creation_id") ?? "");
    if (!container || container.kind !== "container") {
      return graphError(res, 400, 100, "Invalid parameter: creation_id", { error_user_msg: "The media is not ready or does not exist." });
    }
    if (failMode === "publish") {
      return graphError(res, 400, 100, "Media could not be published (fake-meta FAKE_META_FAIL=publish)");
    }
    if (container.publishedAs) return json(res, 200, { id: container.publishedAs }); // idempotent
    const id = nextId();
    const permalink =
      platform === "instagram"
        ? `https://www.instagram.com/p/FAKE${id.slice(-6)}/`
        : `https://www.threads.net/@fake.threads/post/FAKE${id.slice(-6)}`;
    objects.set(id, { kind: "media", platform, permalink });
    container.publishedAs = id;
    published.push({ id, platform, permalink, at: new Date().toISOString(), ...container.fields });
    if (failMode === "ambiguous") {
      // The post went out; only the response is lost.
      return graphError(res, 500, 2, "An unexpected error has occurred. Please retry your request later.", { is_transient: true });
    }
    return json(res, 200, { id });
  }

  // GET /debug_token -> the Page and Instagram account "picked" in the Login dialog
  if (platform === "instagram" && req.method === "GET" && target === "debug_token") {
    return json(res, 200, {
      data: {
        is_valid: true,
        granular_scopes: [
          { scope: "pages_show_list", target_ids: [FAKE_PAGE_ID] },
          { scope: "instagram_basic", target_ids: [FAKE_IG.id] },
        ],
      },
    });
  }

  // GET /{user-id}/content_publishing_limit | /threads_publishing_limit -> posts used in 24 hours
  if (req.method === "GET" && action === (platform === "instagram" ? "content_publishing_limit" : "threads_publishing_limit")) {
    if (failMode === "quota") return graphError(res, 500, 2, "Quota is unavailable (fake-meta)", { is_transient: true });
    const used = published.filter((p) => p.platform === platform).length;
    return json(res, 200, { data: [{ quota_usage: used, config: { quota_total: QUOTA[platform], quota_duration: 86400 } }] });
  }

  // GET /{id}?fields=...  -> the fake Instagram account / Page, container status or media permalink
  if (req.method === "GET" && target && !action) {
    if (platform === "instagram" && target === FAKE_IG.id) return json(res, 200, FAKE_IG);
    if (platform === "instagram" && target === FAKE_PAGE_ID) {
      return json(res, 200, { id: FAKE_PAGE_ID, instagram_business_account: FAKE_IG });
    }
    const obj = objects.get(target);
    if (!obj) return graphError(res, 400, 100, `Object ${target} does not exist`);
    if (obj.kind === "media") return json(res, 200, { id: target, permalink: obj.permalink });
    obj.polls += 1;
    if (failMode === "container") {
      return platform === "instagram"
        ? json(res, 200, { id: target, status_code: "ERROR", status: "Error: Media upload has failed (fake-meta)" })
        : json(res, 200, { id: target, status: "ERROR", error_message: "Media upload has failed (fake-meta)" });
    }
    const done = obj.polls > POLLS_BEFORE_FINISHED;
    return platform === "instagram"
      ? json(res, 200, { id: target, status_code: done ? "FINISHED" : "IN_PROGRESS", status: done ? "Finished" : "In progress" })
      : json(res, 200, { id: target, status: done ? "FINISHED" : "IN_PROGRESS" });
  }

  return graphError(res, 404, 803, `fake-meta does not emulate ${req.method} ${url.pathname}`);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  let params = new URLSearchParams();
  try {
    params = await readParams(req, url);
    res.on("finish", () => log(req, url, params, res.statusCode));
    handle(req, res, url, params);
  } catch (e) {
    console.error("fake-meta error:", e instanceof Error ? e.message : e);
    if (!res.headersSent) json(res, 500, { error: { message: "fake-meta internal error", code: 1 } });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`fake-meta listening on http://${HOST}:${PORT} (fail mode: ${failMode})`);
  console.log(`  META_GRAPH_BASE_URL=http://${HOST}:${PORT}/${IG_VERSION}`);
  console.log(`  THREADS_GRAPH_BASE_URL=http://${HOST}:${PORT}/${THREADS_VERSION}`);
});
