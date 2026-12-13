import type { SensitiveSpot } from "../../shared/sensitive-check.ts";
import { LineIndex, type ReadLimits, type Source, type TextUnit } from "./source.ts";

interface Paragraph {
  start: number;
  end: number;
  /** The blank lines after it, up to the next paragraph. */
  gap: string;
}

const GAP = /\r?\n(?:[ \t]*\r?\n)+/g;

function paragraphsOf(text: string): { lead: string; paragraphs: Paragraph[]; trail: string } {
  const pieces: Array<{ start: number; end: number }> = [];
  let from = 0;
  for (const match of text.matchAll(GAP)) {
    pieces.push({ start: from, end: match.index });
    from = match.index + match[0].length;
  }
  pieces.push({ start: from, end: text.length });
  const paragraphs: Paragraph[] = [];
  for (const piece of pieces) {
    const body = text.slice(piece.start, piece.end);
    const lead = body.length - body.trimStart().length;
    const tail = body.length - body.trimEnd().length;
    if (lead === body.length) continue;
    paragraphs.push({ start: piece.start + lead, end: piece.end - tail, gap: "" });
  }
  paragraphs.forEach((paragraph, index) => {
    const next = paragraphs[index + 1];
    if (next) paragraph.gap = text.slice(paragraph.end, next.start);
  });
  const last = paragraphs.at(-1);
  return { lead: text.slice(0, paragraphs[0]?.start ?? text.length), paragraphs, trail: last ? text.slice(last.end) : "" };
}

/** Text read a paragraph at a time: a message's own text, or a .txt or .md file. `removable`: a paragraph can be
 * taken out without breaking what is left, which holds for prose and not for code or data. */
export function textSource(text: string, base: SensitiveSpot, options: { removable: boolean; lines: boolean; scope: string; limits: ReadLimits }): Source {
  const { lead, paragraphs, trail } = paragraphsOf(text);
  const lines = options.lines ? new LineIndex(text) : null;
  const spot = (number: number, index: number): SensitiveSpot => ({ ...base, paragraph: number, ...(lines ? { line: lines.lineOf(index) } : {}) });
  const units: TextUnit[] = [];
  let capped = false;
  for (const [index, paragraph] of paragraphs.entries()) {
    if (paragraph.start >= options.limits.maxChars || Date.now() > options.limits.deadline) {
      capped = true;
      break;
    }
    const number = index + 1;
    const end = Math.min(paragraph.end, options.limits.maxChars);
    if (end < paragraph.end) capped = true;
    units.push({
      text: text.slice(paragraph.start, end),
      spotAt: (at) => spot(number, paragraph.start + at),
      part: options.removable ? `p${number}` : null,
      group: "text",
      scope: options.scope,
    });
  }
  return {
    units,
    capped,
    partCount: paragraphs.length,
    partSpot: (part) => {
      const number = Number(part.slice(1));
      return spot(number, paragraphs[number - 1]?.start ?? 0);
    },
    ...(options.removable ? {
      without: async (parts: ReadonlySet<string>) => {
        const kept = paragraphs.filter((_, index) => !parts.has(`p${index + 1}`));
        return lead + kept.map((paragraph, index) => text.slice(paragraph.start, paragraph.end) + (index < kept.length - 1 ? paragraph.gap : "")).join("") + trail;
      },
    } : {}),
  };
}
