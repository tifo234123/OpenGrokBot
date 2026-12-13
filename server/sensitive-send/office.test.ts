import { describe, expect, it } from "vitest";

import { detect } from "./detect.ts";
import { documentSource, presentationSource } from "./office.ts";
import type { Source } from "./source.ts";
import { docx, pptx } from "./testing/fixtures.ts";
import { partText, readZip, writeZip } from "./zip.ts";

const OPEN = { deadline: Number.POSITIVE_INFINITY, maxChars: 1_000_000 };
const LIMITS = { maxParts: 1000, maxBytes: 1e8 };
const hitsIn = (source: Source) => source.units.flatMap((unit) => detect(unit.text).map((hit) => ({ kind: hit.kind, spot: unit.spotAt(hit.index), part: unit.part })));

const DECK = pptx([
  { texts: ["Acme x Brightside", "Spring campaign"] },
  { texts: ["Audience", "Urban runners"], picture: true },
  { texts: ["Q3 Financials", "Revenue $4.2M"], notes: "Card on file 4111 1111 1111 1111", chart: { series: "Quarterly revenue", values: [3100000, 4200000] }, picture: true },
  { texts: ["Next steps"], picture: true },
], { sharedPicture: false });

describe("presentationSource", () => {
  it("places each finding on its slide, a speaker note's in the notes", () => {
    expect(hitsIn(presentationSource(DECK, "deck.pptx", OPEN))).toEqual([
      { kind: "financial", spot: { file: "deck.pptx", slide: 3 }, part: "slide3" },
      { kind: "card-number", spot: { file: "deck.pptx", slide: 3, region: "notes" }, part: "slide3" },
    ]);
  });

  it("takes a slide out with its notes, chart, workbook and picture, and every reference to it", async () => {
    const copy = await presentationSource(DECK, "deck.pptx", OPEN).without!(new Set(["slide3"])) as Buffer;
    const parts = readZip(copy, LIMITS);
    for (const gone of ["ppt/slides/slide3.xml", "ppt/notesSlides/notesSlide3.xml", "ppt/charts/chart3.xml", "ppt/embeddings/Workbook3.xlsx", "ppt/media/image3.png", "docProps/app.xml"]) {
      expect(parts.has(gone), gone).toBe(false);
    }
    expect(parts.has("ppt/media/image2.png") && parts.has("ppt/media/image4.png") && parts.has("ppt/slideLayouts/slideLayout1.xml")).toBe(true);
    const deck = partText(parts.get("ppt/presentation.xml")!);
    expect(deck).toContain('<p:sldIdLst><p:sldId id="256" r:id="rId11"/><p:sldId id="257" r:id="rId12"/><p:sldId id="259" r:id="rId14"/></p:sldIdLst>');
    expect(deck).toContain('<p14:sldIdLst><p14:sldId id="256"/><p14:sldId id="257"/><p14:sldId id="259"/></p14:sldIdLst>');
    expect(partText(parts.get("ppt/viewProps.xml")!)).toContain('<p:sldLst><p:sld r:id="rId1" collapse="1"/><p:sld r:id="rId2" collapse="1"/><p:sld r:id="rId4" collapse="1"/></p:sldLst>');
    const everything = [...parts.values()].map(partText).join("\n");
    expect(everything).not.toMatch(/slide3\.xml|Q3 Financials|4111|Quarterly revenue|app\.xml/);
    expect(presentationSource(copy, "deck.pptx", OPEN).units.map((unit) => unit.text)).toEqual(["Acme x Brightside\nSpring campaign", "Audience\nUrban runners", "Next steps"]);
  });

  it("keeps a picture another slide still shows", async () => {
    const shared = pptx([{ texts: ["Cover"], picture: true }, { texts: ["Revenue $4.2M"], picture: true }], { sharedPicture: true });
    const parts = readZip(await presentationSource(shared, "deck.pptx", OPEN).without!(new Set(["slide2"])) as Buffer, LIMITS);
    expect(parts.has("ppt/media/image1.png")).toBe(true);
    expect(parts.has("ppt/slides/slide2.xml")).toBe(false);
  });
});

describe("documentSource", () => {
  const MEMO = docx(["Plan for spring", "Net income was $1,200,000 last quarter", ["Contact", "SSN 123-45-6789"], "Thanks"], { header: "Account no. 12345678", bookmarked: 1 });

  it("numbers body paragraphs as a reader counts them, table cells included, and reads the header", () => {
    expect(hitsIn(documentSource(MEMO, "memo.docx", OPEN)).map(({ kind, spot }) => ({ kind, spot }))).toEqual([
      { kind: "financial", spot: { file: "memo.docx", paragraph: 2 } },
      { kind: "government-id", spot: { file: "memo.docx", paragraph: 4 } },
      { kind: "bank-account", spot: { file: "memo.docx", paragraph: 1, region: "header" } },
    ]);
  });

  it("empties the paragraphs in place, keeping the table's cell and the bookmark around the text", async () => {
    const source = documentSource(MEMO, "memo.docx", OPEN);
    const parts = source.units.filter((unit) => /Net income|SSN/.test(unit.text)).map((unit) => unit.part!);
    const body = partText(readZip(await source.without!(new Set(parts)) as Buffer, LIMITS).get("word/document.xml")!);
    expect(body).not.toMatch(/Net income|123-45-6789/);
    expect(body).toContain('<w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:bookmarkStart w:id="0" w:name="money"/><w:bookmarkEnd w:id="0"/></w:p>');
    expect(body).toContain('<w:tc><w:tcPr/><w:p w:rsidR="00A1"><w:pPr><w:pStyle w:val="Normal"/></w:pPr></w:p></w:tc>');
    expect(body).toContain("Plan for spring");
    expect(body).toContain("Thanks");
  });

  it("offers no removal for a paragraph a field starts in", () => {
    const field = docx(["Revenue $4.2M"]);
    const parts = readZip(field, LIMITS);
    const xml = partText(parts.get("word/document.xml")!).replace("<w:r><w:t", '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:t');
    const withField = writeZip([...parts.values()].map((part) => (part.name === "word/document.xml" ? { name: part.name, data: Buffer.from(xml) } : part)));
    expect(documentSource(withField, "memo.docx", OPEN).units.map((unit) => unit.part)).toEqual([null]);
  });
});
