import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_POLL_ERRORS,
  MIN_POLL_MS,
  runPickerSession,
  type PickerBackend,
} from "../components/image-picker/lib/pickerSession";
import { importSummary } from "../components/image-picker/lib/importSummary";
import { createFormatter } from "../lib/i18n/format";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";

const SESSION = {
  ok: true as const,
  sessionId: "sess-1",
  pickerUri: "https://photos.google.com/picker/sess-1",
  pollIntervalMs: 5_000,
  timeoutMs: 60_000,
};
const IMPORTED = { ok: true as const, imported: 2, skippedVideos: 1, skippedOther: 0 };

function backend(overrides: Partial<PickerBackend> = {}) {
  return {
    create: vi.fn(async () => SESSION),
    poll: vi.fn(async () => ({ ok: true as const, ready: false })),
    importMedia: vi.fn(async () => IMPORTED),
    cancel: vi.fn(async () => ({ ok: true })),
    ...overrides,
  } satisfies PickerBackend;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("runPickerSession", () => {
  it("opens the picker, polls on the interval, then imports", async () => {
    const api = backend();
    api.poll.mockResolvedValueOnce({ ok: true, ready: false }).mockResolvedValueOnce({ ok: true, ready: true });
    const onSession = vi.fn();
    const onImporting = vi.fn();
    const run = runPickerSession(api, { signal: new AbortController().signal, onSession, onImporting });

    await vi.advanceTimersByTimeAsync(0);
    expect(onSession).toHaveBeenCalledWith(SESSION.pickerUri);
    expect(api.poll).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(4_999);
    expect(api.poll).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(api.poll).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5_000);

    await expect(run).resolves.toEqual({
      kind: "imported",
      result: { imported: 2, skippedVideos: 1, skippedOther: 0 },
    });
    expect(api.poll).toHaveBeenCalledTimes(2);
    expect(onImporting).toHaveBeenCalledTimes(1);
    expect(api.importMedia).toHaveBeenCalledWith("sess-1");
    expect(api.cancel).not.toHaveBeenCalled();
  });

  it("keeps an early-stop notice from the import", async () => {
    const api = backend({
      poll: vi.fn(async () => ({ ok: true as const, ready: true })),
      importMedia: vi.fn(async () => ({ ...IMPORTED, notice: "stopped early" })),
    });
    const run = runPickerSession(api, { signal: new AbortController().signal });
    await vi.advanceTimersByTimeAsync(SESSION.pollIntervalMs);
    await expect(run).resolves.toEqual({
      kind: "imported",
      result: { imported: 2, skippedVideos: 1, skippedOther: 0, notice: "stopped early" },
    });
  });

  it("never polls faster than the floor", async () => {
    const api = backend({ create: vi.fn(async () => ({ ...SESSION, pollIntervalMs: 0 })) });
    const controller = new AbortController();
    const run = runPickerSession(api, { signal: controller.signal });
    await vi.advanceTimersByTimeAsync(MIN_POLL_MS - 1);
    expect(api.poll).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(api.poll).toHaveBeenCalledTimes(1);
    controller.abort();
    await expect(run).resolves.toEqual({ kind: "cancelled" });
  });

  it("stops and drops the session when cancelled while waiting", async () => {
    const api = backend();
    const controller = new AbortController();
    const run = runPickerSession(api, { signal: controller.signal });
    await vi.advanceTimersByTimeAsync(5_000);
    controller.abort();
    await expect(run).resolves.toEqual({ kind: "cancelled" });
    expect(api.cancel).toHaveBeenCalledWith("sess-1");
    const polls = api.poll.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(api.poll).toHaveBeenCalledTimes(polls);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("times out after timeoutMs and drops the session", async () => {
    const api = backend();
    const run = runPickerSession(api, { signal: new AbortController().signal });
    await vi.advanceTimersByTimeAsync(SESSION.timeoutMs);
    await expect(run).resolves.toEqual({ kind: "timeout" });
    expect(api.cancel).toHaveBeenCalledWith("sess-1");
    expect(api.importMedia).not.toHaveBeenCalled();
  });

  it("passes server notices through", async () => {
    const create = backend({ create: vi.fn(async () => ({ ok: false as const, notice: "not set up" })) });
    await expect(runPickerSession(create, { signal: new AbortController().signal })).resolves.toEqual({
      kind: "notice",
      notice: "not set up",
    });

    const poll = backend({ poll: vi.fn(async () => ({ ok: false as const, notice: "timed out" })) });
    const run = runPickerSession(poll, { signal: new AbortController().signal });
    await vi.advanceTimersByTimeAsync(SESSION.pollIntervalMs);
    await expect(run).resolves.toEqual({ kind: "notice", notice: "timed out" });
  });

  it("rides out a network blip but gives up after repeated errors", async () => {
    const flaky = backend();
    flaky.poll
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ ok: true, ready: true });
    const ok = runPickerSession(flaky, { signal: new AbortController().signal });
    await vi.advanceTimersByTimeAsync(SESSION.pollIntervalMs * 2);
    await expect(ok).resolves.toMatchObject({ kind: "imported" });

    const down = backend({ poll: vi.fn(async () => Promise.reject(new Error("offline"))) });
    const failed = runPickerSession(down, { signal: new AbortController().signal });
    await vi.advanceTimersByTimeAsync(SESSION.pollIntervalMs * MAX_POLL_ERRORS);
    await expect(failed).resolves.toEqual({ kind: "failed" });
    expect(down.cancel).toHaveBeenCalledWith("sess-1");
  });

  it("does not open the picker when cancelled before the session exists", async () => {
    const api = backend();
    const controller = new AbortController();
    controller.abort();
    const onSession = vi.fn();
    await expect(runPickerSession(api, { signal: controller.signal, onSession })).resolves.toEqual({
      kind: "cancelled",
    });
    expect(onSession).not.toHaveBeenCalled();
    expect(api.cancel).toHaveBeenCalledWith("sess-1");
  });
});

describe("importSummary", () => {
  const f = createFormatter("en");
  it("names what was imported and skipped", () => {
    expect(importSummary({ imported: 1, skippedVideos: 0, skippedOther: 0 }, en, f)).toBe("Imported 1 photo.");
    expect(importSummary({ imported: 3, skippedVideos: 2, skippedOther: 1 }, en, f)).toBe(
      "Imported 3 photos. 2 videos skipped. 1 skipped: already in the Gallery or could not be copied.",
    );
    expect(importSummary({ imported: 0, skippedVideos: 0, skippedOther: 4 }, en, f)).toBe(
      "No new photos imported. 4 skipped: already in the Gallery or could not be copied.",
    );
  });

  it("adds an early-stop notice", () => {
    expect(importSummary({ imported: 2, skippedVideos: 0, skippedOther: 0, notice: "Stopped early." }, en, f)).toBe(
      "Imported 2 photos. Stopped early.",
    );
  });

  it("speaks Indonesian", () => {
    expect(importSummary({ imported: 2, skippedVideos: 1, skippedOther: 0 }, id, createFormatter("id"))).toBe(
      "2 foto diimpor. 1 video dilewati.",
    );
  });
});
