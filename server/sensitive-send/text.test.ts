import { describe, expect, it } from "vitest";

import { textSource } from "./text.ts";

const OPEN = { deadline: Number.POSITIVE_INFINITY, maxChars: 1_000_000 };
const NOTES = "# Spring plan\n\nThe launch is in May.\n\nRevenue target: $2M\nfor the quarter.\n\n\nThanks, Ana\n";

describe("textSource", () => {
  it("reads a paragraph at a time and places each character on its line", () => {
    const source = textSource(NOTES, { file: "notes.md" }, { removable: true, lines: true, scope: "notes.md", limits: OPEN });
    expect(source.units.map((unit) => unit.text)).toEqual(["# Spring plan", "The launch is in May.", "Revenue target: $2M\nfor the quarter.", "Thanks, Ana"]);
    expect(source.units[2]!.spotAt(25)).toEqual({ file: "notes.md", paragraph: 3, line: 6 });
    expect(source.units.map((unit) => unit.part)).toEqual(["p1", "p2", "p3", "p4"]);
    expect(source.partSpot("p3")).toEqual({ file: "notes.md", paragraph: 3, line: 5 });
  });

  it("takes out a paragraph and its blank lines, keeping the rest as written", async () => {
    const source = textSource(NOTES, { file: "notes.md" }, { removable: true, lines: true, scope: "notes.md", limits: OPEN });
    expect(await source.without!(new Set(["p3"]))).toBe("# Spring plan\n\nThe launch is in May.\n\nThanks, Ana\n");
    expect(await source.without!(new Set(["p4"]))).toBe("# Spring plan\n\nThe launch is in May.\n\nRevenue target: $2M\nfor the quarter.\n");
  });

  it("offers no removal for text whose paragraphs are not prose", () => {
    const source = textSource("{\"a\": 1}\n\n{\"b\": 2}", { file: "data.json" }, { removable: false, lines: true, scope: "data.json", limits: OPEN });
    expect(source.units.map((unit) => unit.part)).toEqual([null, null]);
    expect(source.without).toBeUndefined();
  });

  it("stops at the character limit and says so", () => {
    const source = textSource(NOTES, { field: "body" }, { removable: true, lines: false, scope: "body", limits: { ...OPEN, maxChars: 20 } });
    expect(source.units.map((unit) => unit.text)).toEqual(["# Spring plan", "The l"]);
    expect(source.capped).toBe(true);
  });
});
