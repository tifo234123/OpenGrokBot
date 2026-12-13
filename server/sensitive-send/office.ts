// PowerPoint and Word files read from their XML parts. A slide is taken out with every part only it used (its notes,
// charts, the workbooks behind them, its pictures) and every reference to it; a Word paragraph is emptied in place, so
// tables and sections keep their shape.
import { posix } from "node:path";

import type { SensitiveSpot } from "../../shared/sensitive-check.ts";
import type { ReadLimits, Source, TextUnit } from "./source.ts";
import { partText, readZip, writeZip, type ZipPart } from "./zip.ts";

const ZIP_LIMITS = { maxParts: 10_000, maxBytes: 256 * 1024 * 1024 };

const ENTITY: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: "\"", apos: "'" };
const decode = (text: string) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, name: string) => {
  if (name[0] === "#") {
    const code = name[1] === "x" || name[1] === "X" ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return Number.isFinite(code) ? String.fromCodePoint(code) : match;
  }
  return ENTITY[name] ?? match;
});
const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

interface Relationship { id: string; type: string; target: string; external: boolean; tag: string }

const relsName = (part: string) => posix.join(posix.dirname(part), "_rels", `${posix.basename(part)}.rels`);

function relationships(parts: Map<string, ZipPart>, part: string): Relationship[] {
  const rels = parts.get(relsName(part));
  if (!rels) return [];
  return [...partText(rels).matchAll(/<Relationship\b[^>]*?\/?>/g)].map(([tag]) => {
    const target = decode(attribute(tag, "Target") ?? "");
    const external = attribute(tag, "TargetMode") === "External";
    return {
      id: attribute(tag, "Id") ?? "",
      type: attribute(tag, "Type") ?? "",
      target: external ? target : target.startsWith("/") ? target.slice(1) : posix.normalize(posix.join(posix.dirname(part), target)),
      external,
      tag,
    };
  });
}

/** The text of each <a:p> paragraph in DrawingML (slides, notes, charts), a line each, and a chart's cached values. */
function drawingText(xml: string): string {
  const paragraphs = [...xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)].map(([, inner]) =>
    [...inner!.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map(([, text]) => decode(text!)).join(""));
  const values = [...xml.matchAll(/<c:v>([\s\S]*?)<\/c:v>/g)].map(([, text]) => decode(text!));
  return [...paragraphs, ...values].filter((line) => line.trim()).join("\n");
}

const NOTES = /\/notesSlide$/;
const CHART = /\/chart$/;

/** A deck read a slide at a time, with its speaker notes and the charts on it. */
export function presentationSource(bytes: Uint8Array, file: string, limits: ReadLimits): Source {
  const parts = readZip(bytes, ZIP_LIMITS);
  const deck = parts.get("ppt/presentation.xml");
  if (!deck) throw new Error("the file is not a PowerPoint deck");
  const deckRels = new Map(relationships(parts, "ppt/presentation.xml").map((rel) => [rel.id, rel]));
  const slides = [...partText(deck).matchAll(/<p:sldId\b[^>]*?\/>/g)]
    .map(([tag]) => deckRels.get(attribute(tag, "r:id") ?? ""))
    .filter((rel): rel is Relationship => Boolean(rel && parts.has(rel.target)));
  const units: TextUnit[] = [];
  let capped = false;
  let chars = 0;
  for (const [index, slide] of slides.entries()) {
    if (chars > limits.maxChars || Date.now() > limits.deadline) {
      capped = true;
      break;
    }
    const number = index + 1;
    const rels = relationships(parts, slide.target);
    const read = (pattern: RegExp) => rels.filter((rel) => !rel.external && pattern.test(rel.type) && parts.has(rel.target))
      .map((rel) => drawingText(partText(parts.get(rel.target)!))).join("\n");
    const unit = (text: string, spot: SensitiveSpot) => {
      chars += text.length;
      if (text.trim()) units.push({ text, spotAt: () => spot, part: `slide${number}`, group: `slide:${number}`, scope: file });
    };
    unit([drawingText(partText(parts.get(slide.target)!)), read(CHART)].filter(Boolean).join("\n"), { file, slide: number });
    unit(read(NOTES), { file, slide: number, region: "notes" });
  }
  return {
    units,
    capped,
    partCount: slides.length,
    partSpot: (part) => ({ file, slide: Number(part.slice("slide".length)) }),
    without: async (gone) => withoutParts(parts, slides.filter((_, index) => gone.has(`slide${index + 1}`)).map((slide) => slide.target), {
      "ppt/presentation.xml": (xml, ids) => {
        let out = xml;
        for (const id of ids) {
          const entry = new RegExp(`<p:sldId\\b[^>]*?\\sr:id="${id}"[^>]*?/>`).exec(out)?.[0];
          const number = entry && attribute(entry, "id");
          if (number) out = out.replace(new RegExp(`<p14:sldId\\s+id="${number}"\\s*/>`, "g"), "");
        }
        return out;
      },
    }),
  };
}

/** A copy of the package without `seeds`, the parts only they used, the relationships to them, and the self-closing
 * elements that pointed at them. `beforeRefs` edits a part's XML before those elements go, given the removed ids. */
function withoutParts(parts: Map<string, ZipPart>, seeds: string[], beforeRefs: Record<string, (xml: string, ids: string[]) => string> = {}): Buffer {
  const gone = new Set(seeds);
  const owners = (name: string) => !gone.has(name) && !name.endsWith(".rels") && !name.startsWith("[");
  for (let changed = true; changed;) {
    changed = false;
    const used = new Set<string>();
    for (const name of parts.keys()) if (owners(name)) for (const rel of relationships(parts, name)) if (!rel.external) used.add(rel.target);
    for (const rel of relationships(parts, "")) used.add(rel.target);
    for (const name of gone) {
      for (const rel of relationships(parts, name)) {
        if (rel.external || gone.has(rel.target) || used.has(rel.target) || !parts.has(rel.target)) continue;
        gone.add(rel.target);
        changed = true;
      }
    }
  }
  // docProps/app.xml lists every slide's title.
  if (parts.has("docProps/app.xml")) gone.add("docProps/app.xml");
  const edited = new Map<string, Buffer>();
  for (const name of [...parts.keys(), ""]) {
    if ((name && !owners(name)) || (name === "" && !parts.has("_rels/.rels"))) continue;
    const rels = relationships(parts, name);
    const dropped = rels.filter((rel) => !rel.external && gone.has(rel.target));
    if (!dropped.length) continue;
    const ids = dropped.map((rel) => rel.id);
    let relsXml = partText(parts.get(relsName(name))!);
    for (const rel of dropped) relsXml = relsXml.replace(rel.tag, "");
    edited.set(relsName(name), Buffer.from(relsXml, "utf8"));
    if (!name) continue;
    let xml = (beforeRefs[name] ?? ((text: string) => text))(partText(parts.get(name)!), ids);
    for (const id of ids) {
      xml = xml.replace(new RegExp(`<[^<>]*\\sr:\\w+="${id}"[^<>]*/>`, "g"), "");
      if (new RegExp(`\\sr:\\w+="${id}"`).test(xml)) throw new Error("a part still refers to what would be removed");
    }
    edited.set(name, Buffer.from(xml, "utf8"));
  }
  const types = parts.get("[Content_Types].xml");
  if (types) {
    let xml = partText(types);
    for (const name of gone) xml = xml.replace(new RegExp(`<Override\\b[^>]*PartName="/${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*/>`, "g"), "");
    edited.set("[Content_Types].xml", Buffer.from(xml, "utf8"));
  }
  const dropped = new Set([...gone].flatMap((name) => [name, relsName(name)]));
  return writeZip([...parts.values()].filter((part) => !dropped.has(part.name))
    .map((part) => (edited.has(part.name) ? { name: part.name, data: edited.get(part.name)! } : part)));
}

interface WordParagraph { start: number; end: number; leaf: boolean }

/** Every <w:p> element of a part, outermost and nested (a text box's paragraphs sit inside a paragraph's run). */
function wordParagraphs(xml: string): WordParagraph[] {
  const found: WordParagraph[] = [];
  const open: Array<{ start: number; leaf: boolean }> = [];
  for (const match of xml.matchAll(/<w:p(?=[\s>/])[^>]*?(\/?)>|<\/w:p>/g)) {
    if (match[0] === "</w:p>") {
      const top = open.pop();
      if (top) found.push({ start: top.start, end: match.index + match[0].length, leaf: top.leaf });
    } else if (match[1] === "/") {
      found.push({ start: match.index, end: match.index + match[0].length, leaf: true });
    } else {
      for (const outer of open) outer.leaf = false;
      open.push({ start: match.index, leaf: true });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

function wordText(xml: string): string {
  const own = xml.replace(/<w:txbxContent\b[\s\S]*?<\/w:txbxContent>/g, "");
  return [...own.matchAll(/<w:(?:t|delText)(?:\s[^>]*)?>([\s\S]*?)<\/w:(?:t|delText)>|<w:(tab|br|cr)\b[^>]*\/>/g)]
    .map(([, text, mark]) => (mark ? (mark === "tab" ? "\t" : "\n") : decode(text!))).join("");
}

/** The paragraph with its runs gone: its properties and the markers that pair with others elsewhere (bookmarks,
 * comment ranges) stay. Null when a field starts or ends in it, which would leave its partner unpaired. */
function emptied(xml: string): string | null {
  if (/<w:fldChar\b/.test(xml)) return null;
  const open = /^<w:p\b[^>]*>/.exec(xml)?.[0];
  if (!open) return xml;
  const properties = /<w:pPr\b[\s\S]*?<\/w:pPr>|<w:pPr\b[^>]*\/>/.exec(xml)?.[0] ?? "";
  const markers = xml.match(/<w:(?:bookmarkStart|bookmarkEnd|commentRangeStart|commentRangeEnd|permStart|permEnd)\b[^>]*\/>/g) ?? [];
  return `${open}${properties}${markers.join("")}</w:p>`;
}

const WORD_PARTS: Array<{ pattern: RegExp; region?: SensitiveSpot["region"] }> = [
  { pattern: /^word\/document\.xml$/ },
  { pattern: /^word\/header\d*\.xml$/, region: "header" },
  { pattern: /^word\/footer\d*\.xml$/, region: "footer" },
  { pattern: /^word\/(?:footnotes|endnotes)\.xml$/, region: "footnotes" },
  { pattern: /^word\/comments\.xml$/, region: "comments" },
];

/** A Word document read a paragraph at a time, its headers, footers, footnotes and comments included. */
export function documentSource(bytes: Uint8Array, file: string, limits: ReadLimits): Source {
  const parts = readZip(bytes, ZIP_LIMITS);
  if (!parts.has("word/document.xml")) throw new Error("the file is not a Word document");
  const units: TextUnit[] = [];
  const located = new Map<string, { part: string; paragraph: WordParagraph; spot: SensitiveSpot }>();
  let capped = false;
  let chars = 0;
  let bodyParagraphs = 0;
  const names = [...parts.keys()].filter((name) => WORD_PARTS.some((kind) => kind.pattern.test(name)))
    .sort((a, b) => (a === "word/document.xml" ? -1 : b === "word/document.xml" ? 1 : a.localeCompare(b)));
  outer: for (const name of names) {
    const region = WORD_PARTS.find((kind) => kind.pattern.test(name))!.region;
    const xml = partText(parts.get(name)!);
    let number = 0;
    for (const paragraph of wordParagraphs(xml)) {
      if (chars > limits.maxChars || Date.now() > limits.deadline) {
        capped = true;
        break outer;
      }
      const inner = xml.slice(paragraph.start, paragraph.end);
      const text = wordText(inner);
      if (!text.trim()) continue;
      number += 1;
      chars += text.length;
      const spot: SensitiveSpot = { file, paragraph: number, ...(region ? { region } : {}) };
      const id = `${name}@${paragraph.start}`;
      const removable = paragraph.leaf && emptied(inner) !== null;
      if (removable) located.set(id, { part: name, paragraph, spot });
      if (!region) bodyParagraphs += 1;
      units.push({ text, spotAt: () => spot, part: removable ? id : null, group: `${name}`, scope: file });
    }
  }
  return {
    units,
    capped,
    partCount: Math.max(bodyParagraphs, 1),
    partSpot: (part) => located.get(part)?.spot ?? { file },
    without: async (gone) => {
      const edited = new Map<string, string>();
      const byPart = [...gone].map((id) => located.get(id)).filter((one) => one !== undefined)
        .sort((a, b) => b.paragraph.start - a.paragraph.start);
      for (const { part, paragraph } of byPart) {
        const xml = edited.get(part) ?? partText(parts.get(part)!);
        edited.set(part, xml.slice(0, paragraph.start) + emptied(xml.slice(paragraph.start, paragraph.end))! + xml.slice(paragraph.end));
      }
      return writeZip([...parts.values()].map((part) => (edited.has(part.name) ? { name: part.name, data: Buffer.from(edited.get(part.name)!, "utf8") } : part)));
    },
  };
}
