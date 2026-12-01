import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOT_ADMIN_MESSAGE } from "../convex/lib/auth";

// Queries a signed-out visitor may run. Every other query starts with
// `requireAdmin`, so the server rejects it for a signed-out caller.
const PUBLIC_QUERIES = new Set(["settings:get"]);

const queried: string[] = [];

// Stand-in for the Convex client as a signed-out visitor sees it: public queries
// are still loading, admin-only queries fail the way `requireAdmin` fails them.
vi.mock("convex/react", () => ({
  useQuery: (ref: FunctionReference<"query">) => {
    const name = getFunctionName(ref);
    queried.push(name);
    if (!PUBLIC_QUERIES.has(name)) throw new ConvexError(NOT_ADMIN_MESSAGE);
    return undefined;
  },
  useMutation: () => async () => undefined,
  useAction: () => async () => undefined,
  useConvexAuth: () => ({ isLoading: false, isAuthenticated: false }),
}));

const { default: PublicLayout } = await import("../app/(public)/layout");
const { default: LandingPage } = await import("../app/(public)/page");

describe("public landing page for a signed-out visitor", () => {
  beforeEach(() => {
    queried.length = 0;
  });

  it("renders without running admin-only queries", () => {
    const html = renderToString(createElement(PublicLayout, null, createElement(LandingPage)));

    expect(html).toContain("Run your whole content rhythm");
    expect(queried.filter((name) => !PUBLIC_QUERIES.has(name))).toEqual([]);
  });
});
