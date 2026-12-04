import { describe, expect, it } from "vitest";
import sitemap from "../app/sitemap";
import { getSiteUrl } from "../lib/site-url";

describe("getSiteUrl", () => {
  it("prefers the Vercel production domain and adds https", () => {
    expect(
      getSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "cadence-x.vercel.app", NEXT_PUBLIC_SITE_URL: "https://other.test" }),
    ).toBe("https://cadence-x.vercel.app");
  });

  it("falls back to NEXT_PUBLIC_SITE_URL without a trailing slash", () => {
    expect(getSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://my.site/" })).toBe("https://my.site");
  });

  it("falls back to the template default, ignoring blank values", () => {
    expect(getSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: " ", NEXT_PUBLIC_SITE_URL: "" })).toBe("https://cadence.app");
    expect(getSiteUrl({})).toBe("https://cadence.app");
  });
});

describe("sitemap", () => {
  it("lists the home, privacy and terms pages, and not the dashboard", () => {
    const urls = sitemap().map((e) => new URL(e.url).pathname);
    expect(urls).toEqual(expect.arrayContaining(["/privacy", "/terms"]));
    expect(urls.some((p) => p.startsWith("/dashboard"))).toBe(false);
  });

  it("builds URLs from the derived base", () => {
    const prev = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "cadence-x.vercel.app";
    try {
      expect(sitemap().every((e) => e.url.startsWith("https://cadence-x.vercel.app"))).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      else process.env.VERCEL_PROJECT_PRODUCTION_URL = prev;
    }
  });
});
