/** One Google Photos Picker round: create a session, poll until the user has
 *  picked (or time runs out), then import. Backend calls are injected, so the
 *  loop is plain async code tested with fake timers (tests/picker-session.test.ts). */

type Notice = { ok: false; notice: string };

export type PickerSession = {
  ok: true;
  sessionId: string;
  pickerUri: string;
  pollIntervalMs: number;
  timeoutMs: number;
};

export type PickerImport = {
  imported: number;
  skippedVideos: number;
  skippedOther: number;
  /** Server notice when the import stopped early but kept some photos. */
  notice?: string;
};

export interface PickerBackend {
  create(): Promise<PickerSession | Notice>;
  poll(sessionId: string): Promise<{ ok: true; ready: boolean } | Notice>;
  importMedia(sessionId: string): Promise<({ ok: true } & PickerImport) | Notice>;
  cancel(sessionId: string): Promise<unknown>;
}

export type PickerOutcome =
  | { kind: "imported"; result: PickerImport }
  | { kind: "notice"; notice: string }
  | { kind: "timeout" }
  | { kind: "failed" }
  | { kind: "cancelled" };

export interface PickerHooks {
  signal: AbortSignal;
  /** The session exists: open `pickerUri` for the user. */
  onSession?: (pickerUri: string) => void;
  /** The user finished picking; the import has started. */
  onImporting?: () => void;
  now?: () => number;
}

/** Never poll faster than this, whatever the server suggests. */
export const MIN_POLL_MS = 1_000;
/** Give up after this many poll calls in a row that throw (network trouble). */
export const MAX_POLL_ERRORS = 3;

/** Resolves after `ms`, or as soon as `signal` aborts (returns false then). */
function wait(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function runPickerSession(backend: PickerBackend, hooks: PickerHooks): Promise<PickerOutcome> {
  const { signal } = hooks;
  const now = hooks.now ?? Date.now;

  let session: PickerSession | Notice;
  try {
    session = await backend.create();
  } catch {
    return { kind: "failed" };
  }
  if (!session.ok) return { kind: "notice", notice: session.notice };
  const { sessionId } = session;
  const drop = () => void backend.cancel(sessionId).catch(() => {});
  if (signal.aborted) {
    drop();
    return { kind: "cancelled" };
  }
  hooks.onSession?.(session.pickerUri);

  const interval = Math.max(MIN_POLL_MS, session.pollIntervalMs);
  const deadline = now() + session.timeoutMs;
  let errors = 0;
  for (;;) {
    if (!(await wait(interval, signal))) {
      drop();
      return { kind: "cancelled" };
    }
    if (now() >= deadline) {
      drop();
      return { kind: "timeout" };
    }
    let res: { ok: true; ready: boolean } | Notice;
    try {
      res = await backend.poll(sessionId);
      errors = 0;
    } catch {
      if (++errors >= MAX_POLL_ERRORS) {
        drop();
        return { kind: "failed" };
      }
      continue;
    }
    if (signal.aborted) {
      drop();
      return { kind: "cancelled" };
    }
    if (!res.ok) return { kind: "notice", notice: res.notice };
    if (res.ready) break;
  }

  hooks.onImporting?.();
  try {
    const res = await backend.importMedia(sessionId);
    if (!res.ok) return { kind: "notice", notice: res.notice };
    const { imported, skippedVideos, skippedOther, notice } = res;
    return { kind: "imported", result: { imported, skippedVideos, skippedOther, ...(notice ? { notice } : {}) } };
  } catch {
    return { kind: "failed" };
  }
}
