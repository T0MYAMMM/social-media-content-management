import { describe, expect, it } from "vitest";
import { clampPage, patchParams, readPaging } from "../lib/list-params";

const qs = (s: string) => new URLSearchParams(s);

describe("readPaging", () => {
  it("reads the page and an allowed size", () => {
    expect(readPaging(qs("page=3&size=50"))).toEqual({ page: 3, pageSize: 50 });
  });

  it("falls back on anything invalid", () => {
    expect(readPaging(qs("page=-2&size=33"))).toEqual({ page: 1, pageSize: 20 });
    expect(readPaging(qs("page=abc"))).toEqual({ page: 1, pageSize: 20 });
    expect(readPaging(qs("page=2.5&size=10"))).toEqual({ page: 1, pageSize: 10 });
  });
});

describe("patchParams", () => {
  it("changes the page and keeps the filters", () => {
    expect(patchParams(qs("seg=unread&page=2"), { page: 3 })).toBe("seg=unread&page=3");
  });

  it("goes back to page 1 when a filter changes", () => {
    expect(patchParams(qs("seg=unread&page=4"), { seg: "dm" })).toBe("seg=dm");
    expect(patchParams(qs("q=sun&page=4"), { q: "sunset" })).toBe("q=sunset");
  });

  it("goes back to page 1 when the page size changes", () => {
    expect(patchParams(qs("page=4"), { size: 50 })).toBe("size=50");
  });

  it("keeps the page when a filter is set to its current value", () => {
    expect(patchParams(qs("seg=dm&page=4"), { seg: "dm" })).toBe("seg=dm&page=4");
  });

  it("drops defaults and empty filters", () => {
    expect(patchParams(qs("seg=dm&page=2&size=50"), { seg: "all", size: 20 })).toBe("");
    expect(patchParams(qs("page=2"), { page: 1 })).toBe("");
    expect(patchParams(qs("q=sun"), { q: "" })).toBe("");
    expect(patchParams(qs("q=sun"), { q: undefined })).toBe("");
  });

  it("uses an explicit page given with a filter", () => {
    expect(patchParams(qs("status=spark"), { status: "archived", page: 2 })).toBe("status=archived&page=2");
  });

  it("leaves unrelated keys alone", () => {
    expect(patchParams(qs("tab=x&page=2"), { page: 5 })).toBe("tab=x&page=5");
  });
});

describe("clampPage", () => {
  it("moves to the last page only when past the end", () => {
    expect(clampPage(5, 3, 60)).toBe(3);
    expect(clampPage(3, 3, 60)).toBeNull();
    expect(clampPage(5, 1, 0)).toBeNull();
  });
});
