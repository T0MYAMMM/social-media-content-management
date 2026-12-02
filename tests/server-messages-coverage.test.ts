import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { matchServerMessage, translateServerMessage } from "../lib/i18n/server-messages";

// Every message a Convex function can throw as a ConvexError must have a
// client translation (lib/i18n/server-messages.ts). Messages are found two
// ways: string literals passed to `new ConvexError(...)`, and exported
// constants named *_MESSAGE, *_REASON or *_NOTICE (which is how the server
// names user-facing text it throws or stores).

const CONVEX_DIR = join(__dirname, "..", "convex");
const CONSTANT_NAME = /^[A-Z][A-Z0-9_]*_(MESSAGE|REASON|NOTICE)$/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "_generated" ? [] : sourceFiles(path);
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts") ? [path] : [];
  });
}

const files = sourceFiles(CONVEX_DIR).map((path) => ({ path, text: readFileSync(path, "utf8") }));

/** String literals thrown directly, and template literals that would need a pattern. */
function thrownLiterals(): { literals: string[]; templated: string[] } {
  const literals: string[] = [];
  const templated: string[] = [];
  for (const { path, text } of files) {
    for (const m of text.matchAll(/new ConvexError\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*\)/g)) {
      const body = m[2];
      if (m[1] === "`" && body.includes("${")) templated.push(`${relative(CONVEX_DIR, path)}: ${body}`);
      else literals.push(JSON.parse(`"${body.replace(/"/g, '\\"')}"`) as string);
    }
  }
  return { literals, templated };
}

/** Names of SCREAMING_CASE constants passed straight to ConvexError. */
function thrownConstantNames(): string[] {
  return files.flatMap(({ text }) => [...text.matchAll(/new ConvexError\(\s*([A-Z][A-Z0-9_]*)\s*\)/g)].map((m) => m[1]));
}

/** Exported message constants, read from the modules that define them. */
async function messageConstants(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const { path, text } of files) {
    if (!/export const [A-Z][A-Z0-9_]*_(MESSAGE|REASON|NOTICE)\b/.test(text)) continue;
    const mod = (await import(path)) as Record<string, unknown>;
    for (const [name, value] of Object.entries(mod)) {
      if (CONSTANT_NAME.test(name) && typeof value === "string") out.set(name, value);
    }
  }
  return out;
}

describe("server message coverage", async () => {
  const constants = await messageConstants();
  const { literals, templated } = thrownLiterals();

  it("finds the messages it checks", () => {
    expect(literals.length).toBeGreaterThan(0);
    expect(constants.size).toBeGreaterThan(20);
  });

  it("only throws constants it can read", () => {
    const unknown = thrownConstantNames().filter((name) => !constants.has(name));
    expect(unknown).toEqual([]);
  });

  it("throws no templated text (export a constant or add a pattern rule instead)", () => {
    expect(templated).toEqual([]);
  });

  it("maps every thrown literal", () => {
    expect(literals.filter((m) => !matchServerMessage(m))).toEqual([]);
  });

  it("maps every message constant", () => {
    const missing = [...constants].filter(([, m]) => !matchServerMessage(m)).map(([name]) => name);
    expect(missing).toEqual([]);
  });

  it("gives each mapped message different text in English and Indonesian", () => {
    const all = [...literals, ...constants.values()];
    const same = all.filter((m) => translateServerMessage(m, en) === translateServerMessage(m, id));
    expect(same).toEqual([]);
  });
});
