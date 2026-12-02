import { describe, expect, it } from "vitest";
import { addPage, firstPages, joinPages, type PageResult } from "../lib/cursor-pages";

const rows = (...ids: string[]) => ids.map((_id) => ({ _id }));
const result = (ids: string[], isDone: boolean, continueCursor = "c"): PageResult<{ _id: string }> => ({
  page: rows(...ids),
  isDone,
  continueCursor,
});

describe("addPage", () => {
  it("pins the open page where it ended and opens the next one there", () => {
    const pages = addPage(firstPages(), "c1");
    expect(pages).toEqual([{ cursor: null, endCursor: "c1" }, { cursor: "c1" }]);
    expect(addPage(pages, "c2")).toEqual([
      { cursor: null, endCursor: "c1" },
      { cursor: "c1", endCursor: "c2" },
      { cursor: "c2" },
    ]);
  });

  it("starts over from an empty list", () => {
    expect(addPage([], "c")).toEqual(firstPages());
  });
});

describe("joinPages", () => {
  it("joins loaded pages in order without repeats", () => {
    const joined = joinPages([result(["a", "b"], false, "c1"), result(["b", "c"], false, "c2")]);
    expect(joined.items.map((r) => r._id)).toEqual(["a", "b", "c"]);
    expect(joined).toMatchObject({ status: "CanLoadMore", continueCursor: "c2" });
  });

  it("reports loading and the end of the list", () => {
    expect(joinPages([undefined]).status).toBe("LoadingFirstPage");
    expect(joinPages([]).status).toBe("LoadingFirstPage");
    const loading = joinPages([result(["a"], false), undefined]);
    expect(loading).toMatchObject({ status: "LoadingMore", continueCursor: null });
    expect(loading.items).toHaveLength(1);
    expect(joinPages([result(["a"], true)])).toMatchObject({ status: "Exhausted", continueCursor: null });
  });
});
