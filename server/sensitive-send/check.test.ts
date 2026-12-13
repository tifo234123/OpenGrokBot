import { read } from "xlsx";
import { describe, expect, it } from "vitest";

import { checkOutgoing } from "./check.ts";
import { presentationSource } from "./office.ts";
import { docx, pdf, pptx, xlsx } from "./testing/fixtures.ts";

const OPEN = { deadline: Number.POSITIVE_INFINITY, maxChars: 1_000_000 };
const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

const deck = () => pptx([
  { texts: ["Acme x Brightside", "Spring campaign"] },
  { texts: ["Audience", "Urban runners"] },
  { texts: ["Q3 Financials", "Revenue $4.2M", "Gross margin 61%"], notes: "Card on file 4111 1111 1111 1111" },
  { texts: ["Next steps"] },
]);
const email = (body: string) => ({ slug: "GMAIL_SEND_EMAIL", arguments: { recipient_email: "ana@agency.example", cc: ["a@x.io", "b@x.io", "c@x.io"], subject: "Spring deck", body } });

describe("checkOutgoing", () => {
  it("finds what a deck, a workbook and the message carry, where each is, and what Send without it leaves out", async () => {
    const files = [
      { name: "deck.pptx", mime: PPTX, bytes: deck() },
      { name: "budget.xlsx", mime: "application/octet-stream", bytes: xlsx({ Overview: [["Team", "Lead"]], "Q3 P&L": [["Line", "Q3"], ["Revenue", 4200000], ["COGS", 1600000]] }) },
    ];
    const result = await checkOutgoing({ calls: [email("Hi Ana,\n\nThe deck is attached.\n\nThe portal password: Spring2025xyz\n\nBest")], files });
    expect(result.check).toEqual({
      findings: [
        { kind: "credential", spot: { field: "body", paragraph: 3 }, excerpt: "password: Spri••••", removable: true },
        { kind: "financial", spot: { file: "deck.pptx", slide: 3 }, excerpt: "Revenue $4.2M", removable: true },
        { kind: "card-number", spot: { file: "deck.pptx", slide: 3, region: "notes" }, excerpt: "•••• 1111", removable: true },
        { kind: "financial", spot: { file: "budget.xlsx", sheet: "Q3 P&L", cell: "B2" }, excerpt: "Revenue | Q3: 4200000", more: 1, removable: true },
      ],
      unchecked: [],
      capped: [],
      removable: true,
      removes: [{ field: "body", paragraph: 3 }, { file: "deck.pptx", slide: 3 }, { file: "budget.xlsx", sheet: "Q3 P&L" }],
    });
    expect(result.mustAsk).toBe(true);
    expect(result.without!.texts).toEqual([{ call: 0, path: ["body"], text: "Hi Ana,\n\nThe deck is attached.\n\nBest" }]);
    expect(presentationSource(result.without!.files.get(0)!, "deck.pptx", OPEN).units.map((unit) => unit.spotAt(0).slide)).toEqual([1, 2, 3]);
    expect(read(result.without!.files.get(1)!, { type: "buffer" }).SheetNames).toEqual(["Overview"]);
  });

  it("never changes the bytes it was given", async () => {
    const bytes = deck();
    const before = Buffer.from(bytes);
    const result = await checkOutgoing({ calls: [], files: [{ name: "deck.pptx", mime: PPTX, bytes }] });
    expect(result.without?.files.get(0)?.equals(before)).toBe(false);
    expect(bytes.equals(before)).toBe(true);
  });

  it("offers no Send without it when one finding cannot be taken out, and names the page", async () => {
    const result = await checkOutgoing({ calls: [], files: [
      { name: "deck.pptx", mime: PPTX, bytes: deck() },
      { name: "report.pdf", mime: "application/pdf", bytes: pdf([["Overview"], ["EBITDA reached 3,400,000 USD"]]) },
    ] });
    expect(result.check.removable).toBe(false);
    expect(result.check.removes).toEqual([]);
    expect(result.without).toBeUndefined();
    expect(result.check.findings.map((finding) => [finding.spot, finding.removable])).toEqual([
      [{ file: "deck.pptx", slide: 3 }, false], [{ file: "deck.pptx", slide: 3, region: "notes" }, false], [{ file: "report.pdf", page: 2 }, false]]);
  });

  it("offers no Send without it when nothing of the file would be left", async () => {
    const result = await checkOutgoing({ calls: [], files: [{ name: "one.pptx", mime: PPTX, bytes: pptx([{ texts: ["Revenue $4.2M"] }]) }] });
    expect(result.check.findings).toEqual([{ kind: "financial", spot: { file: "one.pptx", slide: 1 }, excerpt: "Revenue $4.2M", removable: false }]);
    expect(result.check.removable).toBe(false);
  });

  it("asks about a file it cannot read, and says why, rather than letting it pass", async () => {
    const damaged = deck().subarray(0, 200);
    const result = await checkOutgoing({ calls: [email("See attached.")], files: [
      { name: "deck.pptx", mime: PPTX, bytes: damaged },
      { name: "photo.png", mime: "image/png", bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47]) },
      { name: "locked.docx", mime: "application/octet-stream", bytes: Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(64)]) },
    ] });
    expect(result.check.findings).toEqual([]);
    expect(result.check.unchecked).toEqual([
      { file: "deck.pptx", reason: "unreadable" }, { file: "photo.png", reason: "unsupported" }, { file: "locked.docx", reason: "encrypted" }]);
    expect(result.mustAsk).toBe(true);
  });

  it("sends a clean message and a clean file without asking", async () => {
    const result = await checkOutgoing({ calls: [email("Hi Ana,\n\nThe spring deck is attached.")], files: [{ name: "memo.docx", mime: "x", bytes: docx(["Plan for spring", "Shoot in May"]) }] });
    expect(result.check.findings).toEqual([]);
    expect(result.mustAsk).toBe(false);
  });

  it("says which file was too large and which it ran out of time for", async () => {
    let calls = 0;
    const result = await checkOutgoing({
      calls: [],
      files: [
        { name: "huge.csv", mime: "text/csv", bytes: Buffer.alloc(200_000, 0x41) },
        { name: "memo.docx", mime: "x", bytes: docx(["Plan"]) },
        { name: "later.docx", mime: "x", bytes: docx(["Plan"]) },
      ],
      now: () => Date.now() + (calls++ >= 3 ? 60_000 : 0),
      limits: { maxFileBytes: 100_000, maxMs: 30_000 },
    });
    expect(result.check.unchecked).toEqual([{ file: "huge.csv", reason: "too-large" }]);
    expect(result.check.capped).toEqual([{ file: "later.docx" }]);
    expect(result.mustAsk).toBe(true);
  });

  it("finds a list of people's addresses in a file, but not the recipients of the message", async () => {
    const csv = "Name,Email\nAna,ana@brightside.io\nBo,bo@brightside.io\nCy,cy@brightside.io\n";
    const result = await checkOutgoing({ calls: [email("Hi all")], files: [{ name: "people.csv", mime: "text/csv", bytes: Buffer.from(csv) }] });
    expect(result.check.findings).toEqual([{ kind: "contact-list", spot: { file: "people.csv", line: 2, cell: "B2" }, excerpt: "3 × a•••@brightside.io", removable: false }]);
  });
});
