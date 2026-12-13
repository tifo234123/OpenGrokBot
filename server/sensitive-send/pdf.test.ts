import { describe, expect, it } from "vitest";

import { detect } from "./detect.ts";
import { pdfSource } from "./pdf.ts";
import { pdf } from "./testing/fixtures.ts";

const OPEN = { deadline: Number.POSITIVE_INFINITY, maxChars: 1_000_000 };

describe("pdfSource", () => {
  it("reads each page's text and places a finding on its page, never offering to take a page out", async () => {
    const source = await pdfSource(pdf([["Spring campaign overview"], ["Q3 results", "EBITDA reached 3,400,000 USD"]]), "report.pdf", OPEN);
    expect(source.units.map((unit) => unit.text.trim())).toEqual(["Spring campaign overview", "Q3 results\nEBITDA reached 3,400,000 USD"]);
    expect(source.units.flatMap((unit) => detect(unit.text).map((hit) => ({ kind: hit.kind, spot: unit.spotAt(hit.index), part: unit.part }))))
      .toEqual([{ kind: "financial", spot: { file: "report.pdf", page: 2 }, part: null }]);
    expect(source.without).toBeUndefined();
  });

  it("stops at the time limit and says so", async () => {
    const source = await pdfSource(pdf([["One"], ["Two"]]), "report.pdf", { ...OPEN, deadline: 0 });
    expect(source.units).toEqual([]);
    expect(source.capped).toBe(true);
  });

  it("throws for bytes that are not a PDF, so the check can list the file as unread", async () => {
    await expect(pdfSource(Buffer.from("%PDF-1.4\nthis is not really a PDF"), "broken.pdf", OPEN)).rejects.toThrow();
  });
});
