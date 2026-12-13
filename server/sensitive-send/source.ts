import type { SensitiveSpot } from "../../shared/sensitive-check.ts";

/** A stretch of text the detectors read, and where each of its characters sits. */
export interface TextUnit {
  text: string;
  spotAt(index: number): SensitiveSpot;
  /** The part "Send without it" would take out with this text (a slide, a sheet, a paragraph, a row), or null when
   * none can be taken out cleanly. */
  part: string | null;
  /** Findings of one kind in one group are listed once on the card, with a count. */
  group: string;
  /** Contact addresses are counted per scope: three in one sheet or one file make a list. */
  scope: string;
}

/** One thing a send carries (its text, or a file), read into units. */
export interface Source {
  units: TextUnit[];
  /** The read stopped at the size or time limit: what follows the last unit was not checked. */
  capped: boolean;
  /** How many parts there are: taking out every one leaves nothing worth sending. */
  partCount: number;
  partSpot(part: string): SensitiveSpot;
  /** The bytes or text without the given parts; absent when no part can be taken out. */
  without?(parts: ReadonlySet<string>): Promise<Buffer | string>;
}

export interface ReadLimits {
  /** Date.now() past which the check stops reading. */
  deadline: number;
  /** Characters of text read per source. */
  maxChars: number;
}

/** The line, from 1, of any character of a text. */
export class LineIndex {
  private readonly breaks: number[] = [];
  constructor(text: string) {
    for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) this.breaks.push(at);
  }
  lineOf(index: number): number {
    let low = 0, high = this.breaks.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (this.breaks[mid]! < index) low = mid + 1;
      else high = mid;
    }
    return low + 1;
  }
}

/** One column letter run for a zero-based column: 0 → A, 27 → AB. */
export function columnName(column: number): string {
  let name = "";
  for (let rest = column + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  return name;
}

/** A row of cells read as one text, " | " between cells, each character mapped back to its cell. */
export function rowUnit(cells: ReadonlyArray<{ text: string; cell: string }>, base: SensitiveSpot, unit: Pick<TextUnit, "part" | "group" | "scope">): TextUnit {
  const starts: number[] = [];
  let text = "";
  for (const cell of cells) {
    if (text) text += " | ";
    starts.push(text.length);
    text += cell.text;
  }
  return {
    ...unit,
    text,
    spotAt(index) {
      let at = 0;
      while (at + 1 < starts.length && starts[at + 1]! <= index) at += 1;
      return { ...base, cell: cells[at]?.cell };
    },
  };
}
