import { describe, expect, it } from "vitest";
import {
  SESSION_TITLE_MAX,
  filterSessions,
  groupSessionsByDay,
  starterPrompts,
  titleFromPrompt,
} from "../lib/copilot-history";

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();

describe("groupSessionsByDay", () => {
  const now = at(2026, 11, 2, 9);

  it("splits chats into today, yesterday and earlier by local day", () => {
    const sessions = [
      { id: "a", startedAt: at(2026, 11, 2, 0) },
      { id: "b", startedAt: at(2026, 11, 1, 23) },
      { id: "c", startedAt: at(2026, 11, 1, 0) },
      { id: "d", startedAt: at(2026, 10, 30, 23) },
    ];
    expect(groupSessionsByDay(sessions, now)).toEqual([
      { id: "today", items: [sessions[0]] },
      { id: "yesterday", items: [sessions[1], sessions[2]] },
      { id: "earlier", items: [sessions[3]] },
    ]);
  });

  it("leaves out empty groups", () => {
    const old = [{ startedAt: at(2026, 0, 1) }];
    expect(groupSessionsByDay(old, now).map((g) => g.id)).toEqual(["earlier"]);
    expect(groupSessionsByDay([], now)).toEqual([]);
  });
});

describe("filterSessions", () => {
  const sessions = [{ title: "Hooks for Reels" }, { title: "Weekly plan" }];

  it("matches titles case-insensitively", () => {
    expect(filterSessions(sessions, "  reels ")).toEqual([sessions[0]]);
  });

  it("keeps every chat for a blank query", () => {
    expect(filterSessions(sessions, " ")).toEqual(sessions);
  });
});

describe("titleFromPrompt", () => {
  it("uses the prompt on one line", () => {
    expect(titleFromPrompt("Plan my\n\nweek  of posts", "New chat")).toBe("Plan my week of posts");
  });

  it("falls back for a blank prompt", () => {
    expect(titleFromPrompt("   ", "New chat")).toBe("New chat");
  });

  it("cuts long prompts at a word and adds an ellipsis", () => {
    const title = titleFromPrompt("word ".repeat(40), "New chat");
    expect(title.endsWith("…")).toBe(true);
    expect(title.length).toBeLessThanOrEqual(SESSION_TITLE_MAX + 1);
    expect(title).not.toMatch(/ …$/);
  });
});

describe("starterPrompts", () => {
  const templates = ["Hooks about {pillar}", "Plan {pillar} posts"];
  const generic = ["One", "Two", "Three", "Four", "Five"];

  it("builds one prompt per pillar, cycling templates", () => {
    expect(starterPrompts(["Craft", " ", "Process", "Tools"], templates, generic, 3)).toEqual([
      { text: "Hooks about Craft", pillarIndex: 0 },
      { text: "Plan Process posts", pillarIndex: 2 },
      { text: "Hooks about Tools", pillarIndex: 3 },
    ]);
  });

  it("falls back to generic starters without pillars", () => {
    expect(starterPrompts(undefined, templates, generic)).toEqual([
      { text: "One" },
      { text: "Two" },
      { text: "Three" },
      { text: "Four" },
    ]);
  });
});
