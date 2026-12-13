// Small, real Office and PDF files built in memory, with the parts PowerPoint and Word write: relationships, content
// types, a layout and master, speaker notes, a chart, a picture, document properties.
import { utils, write } from "xlsx";

import { writeZip } from "../zip.ts";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const zip = (parts: Record<string, string | Buffer>) =>
  writeZip(Object.entries(parts).map(([name, data]) => ({ name, data: typeof data === "string" ? Buffer.from(data, "utf8") : data })));

const NS_P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rels = (items: Array<[string, string, string]>) =>
  `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join("")}</Relationships>`;
const shapes = (texts: string[]) => texts.map((text, index) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${index + 2}" name="Text ${index + 1}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en-US"/><a:t>${escape(text)}</a:t></a:r></a:p></p:txBody></p:sp>`).join("");

export interface SlideFixture {
  texts: string[];
  notes?: string;
  /** A chart's series name and its cached values. */
  chart?: { series: string; values: number[] };
  picture?: boolean;
}

/** A 16:9 deck with one layout. Slides with a picture share one image file when `sharedPicture` is set. */
export function pptx(slides: SlideFixture[], options: { sharedPicture?: boolean } = {}): Buffer {
  const parts: Record<string, string | Buffer> = {};
  const overrides: string[] = [
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
    '<Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>',
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>',
  ];
  const deckRels: Array<[string, string, string]> = [["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "viewProps", "viewProps.xml"]];
  const viewRels: Array<[string, string, string]> = [];
  slides.forEach((slide, index) => {
    const n = index + 1;
    const slideRels: Array<[string, string, string]> = [["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"]];
    let frames = "";
    if (slide.notes !== undefined) {
      slideRels.push(["rId2", "notesSlide", `../notesSlides/notesSlide${n}.xml`]);
      parts[`ppt/notesSlides/notesSlide${n}.xml`] = `${XML}<p:notes ${NS_P}><p:cSld><p:spTree>${shapes([slide.notes])}</p:spTree></p:cSld></p:notes>`;
      parts[`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`] = rels([["rId1", "slide", `../slides/slide${n}.xml`]]);
      overrides.push(`<Override PartName="/ppt/notesSlides/notesSlide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`);
    }
    if (slide.chart) {
      slideRels.push(["rId3", "chart", `../charts/chart${n}.xml`]);
      frames += `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="20" name="Chart"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId3"/></a:graphicData></a:graphic></p:graphicFrame>`;
      parts[`ppt/charts/chart${n}.xml`] = `${XML}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${REL}"><c:chart><c:plotArea><c:barChart><c:ser><c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>${escape(slide.chart.series)}</c:v></c:pt></c:strCache></c:strRef></c:tx><c:val><c:numRef><c:numCache>${slide.chart.values.map((value, at) => `<c:pt idx="${at}"><c:v>${value}</c:v></c:pt>`).join("")}</c:numCache></c:numRef></c:val></c:ser></c:barChart></c:plotArea></c:chart><c:externalData r:id="rId1"/></c:chartSpace>`;
      parts[`ppt/charts/_rels/chart${n}.xml.rels`] = rels([["rId1", "package", `../embeddings/Workbook${n}.xlsx`]]);
      parts[`ppt/embeddings/Workbook${n}.xlsx`] = xlsx({ Sheet1: [[slide.chart.series], ...slide.chart.values.map((value) => [value])] });
      overrides.push(`<Override PartName="/ppt/charts/chart${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
    }
    if (slide.picture) {
      const image = options.sharedPicture ? "image1.png" : `image${n}.png`;
      slideRels.push(["rId4", "image", `../media/${image}`]);
      frames += `<p:pic><p:nvPicPr><p:cNvPr id="30" name="Picture"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId4"/></p:blipFill><p:spPr/></p:pic>`;
      parts[`ppt/media/${image}`] = Buffer.from(`PNG-${image}`);
    }
    parts[`ppt/slides/slide${n}.xml`] = `${XML}<p:sld ${NS_P}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes(slide.texts)}${frames}</p:spTree></p:cSld></p:sld>`;
    parts[`ppt/slides/_rels/slide${n}.xml.rels`] = rels(slideRels);
    overrides.push(`<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
    deckRels.push([`rId${10 + n}`, "slide", `slides/slide${n}.xml`]);
    viewRels.push([`rId${n}`, "slide", `slides/slide${n}.xml`]);
  });
  const ids = slides.map((_, index) => 256 + index);
  parts["[Content_Types].xml"] = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>${overrides.join("")}</Types>`;
  parts["_rels/.rels"] = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  parts["docProps/app.xml"] = `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Slides>${slides.length}</Slides><TitlesOfParts><vt:vector size="${slides.length}" baseType="lpstr">${slides.map((slide) => `<vt:lpstr>${escape(slide.texts[0] ?? "")}</vt:lpstr>`).join("")}</vt:vector></TitlesOfParts></Properties>`;
  parts["ppt/presentation.xml"] = `${XML}<p:presentation ${NS_P}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${ids.map((id, index) => `<p:sldId id="${id}" r:id="rId${11 + index}"/>`).join("")}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"><p14:section name="Default" id="{00000000-0000-0000-0000-000000000001}"><p14:sldIdLst>${ids.map((id) => `<p14:sldId id="${id}"/>`).join("")}</p14:sldIdLst></p14:section></p14:sectionLst></p:ext></p:extLst></p:presentation>`;
  parts["ppt/_rels/presentation.xml.rels"] = rels(deckRels);
  parts["ppt/viewProps.xml"] = `${XML}<p:viewPr ${NS_P}><p:outlineViewPr><p:cViewPr><p:scale><a:sx n="33" d="100"/><a:sy n="33" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr><p:sldLst>${slides.map((_, index) => `<p:sld r:id="rId${index + 1}" collapse="1"/>`).join("")}</p:sldLst></p:outlineViewPr></p:viewPr>`;
  parts["ppt/_rels/viewProps.xml.rels"] = rels(viewRels);
  parts["ppt/slideMasters/slideMaster1.xml"] = `${XML}<p:sldMaster ${NS_P}><p:cSld><p:spTree/></p:cSld><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
  parts["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"]]);
  parts["ppt/slideLayouts/slideLayout1.xml"] = `${XML}<p:sldLayout ${NS_P}><p:cSld name="Title and Content"><p:spTree/></p:cSld></p:sldLayout>`;
  parts["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]);
  return zip(parts);
}

const NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const paragraph = (text: string) => `<w:p w:rsidR="00A1"><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:t xml:space="preserve">${escape(text)}</w:t></w:r></w:p>`;

/** A document with body paragraphs (a string[] row is a table row of cells), and a header when given. */
export function docx(body: Array<string | string[]>, options: { header?: string; bookmarked?: number } = {}): Buffer {
  const blocks = body.map((block, index) => {
    if (Array.isArray(block)) return `<w:tbl><w:tblPr/><w:tr>${block.map((cell) => `<w:tc><w:tcPr/>${paragraph(cell)}</w:tc>`).join("")}</w:tr></w:tbl>`;
    if (options.bookmarked !== index) return paragraph(block);
    return `<w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:bookmarkStart w:id="0" w:name="money"/><w:r><w:t>${escape(block)}</w:t></w:r><w:bookmarkEnd w:id="0"/></w:p>`;
  }).join("");
  const parts: Record<string, string> = {
    "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${options.header ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : ""}</Types>`,
    "_rels/.rels": rels([["rId1", "officeDocument", "word/document.xml"]]),
    "word/document.xml": `${XML}<w:document ${NS_W}><w:body>${blocks}<w:sectPr>${options.header ? '<w:headerReference w:type="default" r:id="rId1"/>' : ""}</w:sectPr></w:body></w:document>`,
    "word/_rels/document.xml.rels": rels(options.header ? [["rId1", "header", "header1.xml"]] : []),
  };
  if (options.header) parts["word/header1.xml"] = `${XML}<w:hdr ${NS_W}>${paragraph(options.header)}</w:hdr>`;
  return zip(parts);
}

export function xlsx(sheets: Record<string, unknown[][]>): Buffer {
  const book = utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) utils.book_append_sheet(book, utils.aoa_to_sheet(rows), name);
  return write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

/** A PDF with one page per entry, each line set in Helvetica. */
export function pdf(pages: string[][]): Buffer {
  const pdfEscape = (text: string) => text.replace(/[\\()]/g, (char) => `\\${char}`);
  const objects: string[] = ["<< /Type /Catalog /Pages 2 0 R >>", ""];
  const kids: string[] = [];
  const font = 3;
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (const lines of pages) {
    const content = lines.map((line, index) => `BT /F1 12 Tf 72 ${720 - index * 20} Td (${pdfEscape(line)}) Tj ET`).join("\n");
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const contentId = objects.length;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`);
    kids.push(`${objects.length} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(out.length);
    out += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
