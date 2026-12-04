import { describe, expect, it } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { parseAcceptLanguage, resolveLocale } from "../lib/i18n/config";
import { createFormatter, fmt } from "../lib/i18n/format";

type Tree = { [key: string]: string | Tree };

/** Every leaf path of a dictionary, e.g. "shell.items.pulse". */
function leafPaths(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [path] : leafPaths(value, path);
  });
}

function leafValues(tree: Tree): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[key, value] as [string, string]] : leafValues(value),
  );
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe("dictionaries", () => {
  const enPaths = leafPaths(en as Tree).sort();
  const idPaths = leafPaths(id as Tree).sort();

  it("id has exactly the keys of en", () => {
    expect(idPaths).toEqual(enPaths);
  });

  it("every leaf is a string", () => {
    for (const [, value] of [...leafValues(en as Tree), ...leafValues(id as Tree)]) {
      expect(typeof value).toBe("string");
    }
  });

  it("no string contains an em dash or en dash", () => {
    const offenders = [...leafValues(en as Tree), ...leafValues(id as Tree)].filter(([, v]) => /[–—]/.test(v));
    expect(offenders).toEqual([]);
  });

  it("id uses the same placeholders as en", () => {
    const get = (tree: Tree, path: string) =>
      path.split(".").reduce<string | Tree>((node, key) => (node as Tree)[key], tree) as string;
    const mismatched = enPaths.filter(
      (path) => placeholders(get(en as Tree, path)).join() !== placeholders(get(id as Tree, path)).join(),
    );
    expect(mismatched).toEqual([]);
  });
});

describe("resolveLocale", () => {
  it("lets a valid cookie win over Accept-Language", () => {
    expect(resolveLocale({ cookie: "en", acceptLanguage: "id-ID,id;q=0.9" })).toBe("en");
    expect(resolveLocale({ cookie: "id", acceptLanguage: "en-US,en;q=0.9" })).toBe("id");
  });

  it("ignores an unknown cookie value", () => {
    expect(resolveLocale({ cookie: "fr", acceptLanguage: "id-ID" })).toBe("id");
  });

  it("follows Accept-Language when there is no cookie", () => {
    expect(resolveLocale({ acceptLanguage: "id-ID,id;q=0.9,en;q=0.8" })).toBe("id");
    expect(resolveLocale({ acceptLanguage: "id" })).toBe("id");
    expect(resolveLocale({ acceptLanguage: "en-GB,en;q=0.9" })).toBe("en");
  });

  it("respects q-values", () => {
    expect(resolveLocale({ acceptLanguage: "en;q=0.5,id;q=0.9" })).toBe("id");
  });

  it("uses the first supported language", () => {
    expect(resolveLocale({ acceptLanguage: "fr-FR,id;q=0.8" })).toBe("id");
  });

  it("falls back to English", () => {
    expect(resolveLocale({})).toBe("en");
    expect(resolveLocale({ acceptLanguage: "fr-FR,de;q=0.9" })).toBe("en");
    expect(resolveLocale({ cookie: null, acceptLanguage: "" })).toBe("en");
  });

  it("drops q=0 and wildcards", () => {
    expect(parseAcceptLanguage("id;q=0, *, en")).toEqual(["en"]);
  });
});

describe("formatting", () => {
  it("fills placeholders", () => {
    expect(fmt("Hi {name}, {n} new", { name: "Ana", n: 3 })).toBe("Hi Ana, 3 new");
    expect(fmt("Keep {missing}")).toBe("Keep {missing}");
  });

  it("formats dates with Intl month names per locale", () => {
    const ts = new Date(2026, 11, 3, 12).getTime();
    expect(createFormatter("en").date(ts)).toBe("Dec 3, 2026");
    expect(createFormatter("id").date(ts)).toBe("3 Des 2026");
  });

  it("formats numbers per locale", () => {
    expect(createFormatter("en").number(12345)).toBe("12,345");
    expect(createFormatter("id").number(12345)).toBe("12.345");
  });

  it("picks plural forms", () => {
    const f = createFormatter("en");
    expect(f.plural(1, { one: "{count} post", other: "{count} posts" })).toBe("1 post");
    expect(f.plural(4, { one: "{count} post", other: "{count} posts" })).toBe("4 posts");
  });
});

describe("server messages", async () => {
  const { translateServerMessage } = await import("../lib/i18n/server-messages");
  const { NOT_ADMIN_MESSAGE } = await import("../convex/lib/auth");
  const { AMBIGUOUS_LOCKED_REASON, AMBIGUOUS_CONFIRM_NOTICE } = await import("../convex/lib/publishState");

  it("maps the Indonesian server text to English and back to Indonesian", () => {
    expect(translateServerMessage(NOT_ADMIN_MESSAGE, en)).toBe(en.server.notAdmin);
    expect(translateServerMessage(NOT_ADMIN_MESSAGE, id)).toBe(id.server.notAdmin);
  });

  it("maps fixed English server notices to the active language", () => {
    expect(translateServerMessage(AMBIGUOUS_LOCKED_REASON, id)).toBe(id.server.ambiguousLocked);
    expect(translateServerMessage(AMBIGUOUS_CONFIRM_NOTICE, id)).toBe(id.server.ambiguousConfirm);
  });

  it("fills placeholders from patterned messages", () => {
    expect(translateServerMessage("Threads token expired. Reconnect the account.", id)).toBe(
      "Token Threads kedaluwarsa. Hubungkan ulang akun.",
    );
  });

  it("fills the count in the webhook auto-pause reason", async () => {
    const { AUTO_PAUSE_REASON, AUTO_PAUSE_AFTER } = await import("../convex/lib/webhooks");
    expect(translateServerMessage(AUTO_PAUSE_REASON, id)).toBe(
      `Dimatikan setelah ${AUTO_PAUSE_AFTER} percobaan gagal berturut-turut.`,
    );
  });

  it("passes unknown text through unchanged", () => {
    expect(translateServerMessage("(#100) Invalid parameter", id)).toBe("(#100) Invalid parameter");
  });
});

describe("legal pages", () => {
  const keys = (t: Tree): string[] => Object.entries(t).flatMap(([k, v]) => (typeof v === "string" ? [k] : [k, ...keys(v).map((x) => `${k}.${x}`)]));
  it("en and id legal have the same keys in the same order", () => {
    expect(keys(id.legal as Tree)).toEqual(keys(en.legal as Tree));
  });
  it("every legal string is non-empty", () => {
    for (const [, v] of [...leafValues(en.legal as Tree), ...leafValues(id.legal as Tree)]) expect(v.trim()).not.toBe("");
  });
});
