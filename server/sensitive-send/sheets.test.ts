import { read, utils } from "xlsx";
import { describe, expect, it } from "vitest";

import { detect } from "./detect.ts";
import { csvSource, workbookSource } from "./sheets.ts";
import { xlsx } from "./testing/fixtures.ts";
import { partText, readZip } from "./zip.ts";

const OPEN = { deadline: Number.POSITIVE_INFINITY, maxChars: 1_000_000 };
const hitsIn = (source: ReturnType<typeof csvSource>) =>
  source.units.flatMap((unit) => detect(unit.text).map((hit) => ({ kind: hit.kind, spot: unit.spotAt(hit.index), part: unit.part })));

describe("csvSource", () => {
  const CSV = "Month,Revenue,Card\r\nJan,\"4,200,000\",\r\nFeb,5100000,4111 1111 1111 1111\r\n";

  it("reads each number under its column's header and places it in its cell", () => {
    expect(hitsIn(csvSource(CSV, "q3.csv", OPEN))).toEqual([
      { kind: "financial", spot: { file: "q3.csv", line: 2, cell: "B2" }, part: "r2" },
      { kind: "financial", spot: { file: "q3.csv", line: 3, cell: "B3" }, part: "r3" },
      { kind: "card-number", spot: { file: "q3.csv", line: 3, cell: "C3" }, part: "r3" },
    ]);
  });

  it("takes out a data row as it was written and never the header", async () => {
    const source = csvSource(CSV, "q3.csv", OPEN);
    expect(source.units[0]!.part).toBeNull();
    expect(await source.without!(new Set(["r3"]))).toBe("Month,Revenue,Card\r\nJan,\"4,200,000\",\r\n");
  });
});

describe("workbookSource", () => {
  const book = xlsx({ Overview: [["Team", "Lead"], ["Design", "Ana"]], "Q3 P&L": [["Line", "Q3"], ["Revenue", 4200000], ["Card on file", 4111111111111111]] });

  it("places a finding on its sheet and cell, a long number read by its digits", () => {
    const source = workbookSource(book, "budget.xlsx", OPEN, { removable: true });
    expect(hitsIn(source)).toEqual([
      { kind: "financial", spot: { file: "budget.xlsx", sheet: "Q3 P&L", cell: "B2" }, part: "s1" },
      { kind: "card-number", spot: { file: "budget.xlsx", sheet: "Q3 P&L", cell: "B3" }, part: "s1" },
    ]);
    expect(source.partSpot("s1")).toEqual({ file: "budget.xlsx", sheet: "Q3 P&L" });
  });

  it("writes a copy without the sheet that keeps no trace of it, its strings and names included", async () => {
    const source = workbookSource(book, "budget.xlsx", OPEN, { removable: true });
    const copy = await source.without!(new Set(["s1"])) as Buffer;
    const again = read(copy, { type: "buffer" });
    expect(again.SheetNames).toEqual(["Overview"]);
    expect(utils.sheet_to_json(again.Sheets.Overview!, { header: 1 })).toEqual([["Team", "Lead"], ["Design", "Ana"]]);
    const everything = [...readZip(copy, { maxParts: 100, maxBytes: 1e8 }).values()].map(partText).join("\n");
    expect(everything).not.toMatch(/Q3 P&(?:amp;)?L|Card on file|4200000|4111111111111111/);
  });

  it("stops at the row limit and says the rest was not read", () => {
    const rows = Array.from({ length: 30 }, (_, index) => [`Row ${index}`, index]);
    const source = workbookSource(xlsx({ Big: rows }), "big.xlsx", { ...OPEN, maxChars: 40 }, { removable: true });
    expect(source.capped).toBe(true);
    expect(source.units.length).toBeLessThan(30);
  });
});
