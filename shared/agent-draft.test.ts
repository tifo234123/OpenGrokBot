import { describe, expect, it } from "vitest";

import { AGENT_DRAFT_BODIES, parseAgentDraft } from "./agent-draft.ts";

const catalog = new Set(["gmail", "googlecalendar", "slack"]);
const draft = (fields: Record<string, unknown>) => JSON.stringify({ name: "Inbox Helper", body: "droplet", color: "coral", summary: "Sorts email.", systemPrompt: "You are an email helper.", apps: ["gmail"], ...fields });

describe("parseAgentDraft", () => {
  it("drafts in the six bodies the Personality Creator is told about, and no other", () => {
    expect(AGENT_DRAFT_BODIES).toEqual(["pebble", "droplet", "softcube", "bean", "softstar", "cursor"]);
    expect(parseAgentDraft(draft({ body: "glint" }), catalog)).toMatchObject({ body: "pebble" });
  });

  it("reads a well-formed draft as written", () => {
    expect(parseAgentDraft(draft({}), catalog)).toEqual({
      name: "Inbox Helper", body: "droplet", color: "coral", summary: "Sorts email.", systemPrompt: "You are an email helper.", apps: ["gmail"],
    });
  });

  it("falls back to the default body and colour for ones the app doesn't have, and takes a body by its shown name", () => {
    expect(parseAgentDraft(draft({ body: "dragon", color: "magenta" }), catalog)).toMatchObject({ body: "pebble", color: "green" });
    expect(parseAgentDraft(draft({ body: "Soft cube", color: " Teal " }), catalog)).toMatchObject({ body: "softcube", color: "teal" });
    expect(parseAgentDraft(draft({ body: "Mark", color: 7 }), catalog)).toMatchObject({ body: "cursor", color: "green" });
  });

  it("drops apps the catalog doesn't list, repeats and non-strings, and every app while the catalog is unknown", () => {
    expect(parseAgentDraft(draft({ apps: ["Gmail", "gmail", "made-up-crm", 4, "slack"] }), catalog)!.apps).toEqual(["gmail", "slack"]);
    expect(parseAgentDraft(draft({ apps: "gmail" }), catalog)!.apps).toEqual([]);
    expect(parseAgentDraft(draft({ apps: ["gmail"] }), null)!.apps).toEqual([]);
    expect(parseAgentDraft(draft({ apps: Array.from({ length: 12 }, () => "gmail").map((slug, index) => `${slug}${index}`).concat(["gmail"]) }), new Set(Array.from({ length: 13 }, (_, index) => `gmail${index}`).concat("gmail")))!.apps).toHaveLength(8);
  });

  it("cuts the text fields to size and keeps a name and summary to one line", () => {
    const parsed = parseAgentDraft(draft({ name: `  Inbox\n  ${"x".repeat(80)}`, summary: "One\nline", systemPrompt: `  ${"word ".repeat(2000)}` }), catalog)!;
    expect(parsed.name).toBe(`Inbox ${"x".repeat(54)}`);
    expect(parsed.summary).toBe("One line");
    expect(parsed.systemPrompt.length).toBeLessThanOrEqual(6000);
    expect(parsed.systemPrompt.startsWith("word word")).toBe(true);
  });

  it("is null without instructions or for anything but a JSON object", () => {
    expect(parseAgentDraft(draft({ systemPrompt: "   " }), catalog)).toBeNull();
    expect(parseAgentDraft(draft({ systemPrompt: 3 }), catalog)).toBeNull();
    expect(parseAgentDraft("[1, 2]", catalog)).toBeNull();
    expect(parseAgentDraft("{\"name\": \"Half", catalog)).toBeNull();
    expect(parseAgentDraft(JSON.stringify({ systemPrompt: "Be kind." }), catalog)).toEqual({ name: "", body: "pebble", color: "green", summary: "", systemPrompt: "Be kind.", apps: [] });
  });
});
