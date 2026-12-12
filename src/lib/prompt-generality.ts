const LONG_WORDS = 350;
const MANY_SPECIFICS = 8;

const LINK = /\bhttps?:\/\/\S+|\bwww\.\S+|\b[\w.+-]+@[\w-]+\.[\w.-]+/gi;
const MONTH_DAY = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d/gi;
const DIGITS = /\d[\d,.:/-]*/g;

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/** Links, addresses, dates and other numbers in instructions: each one an agent will act on as written. */
export function promptSpecifics(text: string): number {
  const links = count(text, LINK);
  const rest = text.replace(LINK, " ");
  return links + count(rest, MONTH_DAY) + count(rest.replace(MONTH_DAY, " "), DIGITS);
}

/** Why instructions are worth keeping more general, or null. A hint only: long or detailed instructions still save. */
export function generalityHint(text: string): "long" | "specific" | null {
  if (text.trim().split(/\s+/).filter(Boolean).length > LONG_WORDS) return "long";
  return promptSpecifics(text) >= MANY_SPECIFICS ? "specific" : null;
}
