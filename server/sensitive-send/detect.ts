import { contactSpans, secretSpans } from "../../shared/publish-scrub.ts";
import type { SensitiveKind } from "../../shared/sensitive-check.ts";

/** One thing found in a text, where it starts, and how the card may show it. */
export interface Hit {
  kind: Exclude<SensitiveKind, "contact-list">;
  index: number;
  excerpt: string;
}

const FINANCE_TERM = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:revenues?|sales|turnover|gross (?:margin|profit)|net (?:margin|income|profit|loss)|`
  + String.raw`operating (?:margin|income|profit|loss)|margins?|ebitda|ebit|p ?& ?l|profit (?:and|&) loss|income statement|balance sheet|`
  + String.raw`cash ?flow|burn rate|runway|arr|mrr|bookings|forecast|budget|payroll|salar(?:y|ies)|compensation|valuation|cap table|`
  + String.raw`cogs|opex|capex|earnings|profits?|losses|receita|faturamento|lucro|margem|or[çc]amento|sal[aá]rios?)(?![\p{L}\p{N}])`, "giu");

const SCALE = String.raw`(?:\s?(?:k|m|mm|bn|b|million|billion|thousand|mil|mi|bi|mio|mrd)(?![\p{L}]))?`;
const NUMBER = String.raw`\d[\d,.\s]*\d|\d`;
const AMOUNTS: RegExp[] = [
  new RegExp(String.raw`(?:[$€£¥₹]|R\$|(?<![\p{L}])(?:USD|EUR|GBP|JPY|INR|BRL|CHF|CAD|AUD)\s?)\s?-?(?:${NUMBER})${SCALE}`, "giu"),
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])(?:${NUMBER})${SCALE}\s?(?:USD|EUR|GBP|BRL|dollars|euros|pounds|reais)(?![\p{L}])`, "giu"),
  /(?<![\p{L}\p{N}.,])\d+(?:[.,]\d+)?\s?(?:million|billion|bn|mm)(?![\p{L}])/giu,
  /(?<![\p{L}\p{N}.,])\d+(?:\.\d+)?[MBK](?![\p{L}\p{N}])/gu,
  /(?<![\p{L}\p{N}.,])-?\d+(?:[.,]\d+)?\s?%/gu,
  /(?<![\p{L}\p{N}.,])\d{1,3}(?:[,.]\d{3})+(?:[.,]\d+)?(?![\p{N}])|(?<![\p{L}\p{N}.,])\d{4,}(?:\.\d+)?(?![\p{L}\p{N}])/gu,
];
/** A year on its own is not an amount: "2025 forecast". */
const YEAR = /^(?:19|20)\d\d$/;

const collapse = (text: string) => text.replace(/\s+/g, " ").trim();

function financial(text: string): Hit[] {
  const terms = [...text.matchAll(FINANCE_TERM)];
  if (!terms.length) return [];
  let amount: RegExpMatchArray | undefined;
  for (const pattern of AMOUNTS) {
    for (const match of text.matchAll(pattern)) {
      if (YEAR.test(match[0].trim())) continue;
      if (!amount || match.index! < amount.index!) amount = match;
      break;
    }
  }
  if (!amount) return [];
  const at = amount.index!;
  // The label is usually written before its figure ("Revenue $4.2M"), so the nearest term before it wins.
  const before = terms.filter((one) => one.index! < at && at - one.index! <= 80).at(-1);
  const term = before ?? terms.reduce((best, one) => (Math.abs(one.index! - at) < Math.abs(best.index! - at) ? one : best));
  const start = Math.min(term.index!, at);
  const end = Math.max(term.index! + term[0].length, at + amount[0].trimEnd().length);
  const excerpt = end - start <= 80 ? collapse(text.slice(start, end)) : `${collapse(term[0])} … ${collapse(amount[0])}`;
  return [{ kind: "financial", index: at, excerpt }];
}

const lastFour = (digits: string) => `•••• ${digits.slice(-4)}`;

function luhn(digits: string): boolean {
  let sum = 0;
  for (let at = 0; at < digits.length; at += 1) {
    let digit = Number(digits[digits.length - 1 - at]);
    if (at % 2 === 1) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return sum % 10 === 0;
}

const CARD = /(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])/g;

function cards(text: string): Hit[] {
  const hits: Hit[] = [];
  for (const match of text.matchAll(CARD)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19 || !/^[2-6]/.test(digits) || /^(\d)\1+$/.test(digits) || !luhn(digits)) continue;
    hits.push({ kind: "card-number", index: match.index, excerpt: lastFour(digits) });
  }
  return hits;
}

const IBAN = /(?<![A-Z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}(?![A-Z0-9])/g;
const ACCOUNT = /(?<![\p{L}])(?:account|acct|a\/c|conta|kontonummer|routing|aba|sort code|bsb)(?:\s*(?:no\.?|number|num|nr\.?|#))?\s*[:#]?\s*((?:\d[ -]?){5,16}\d)(?![\d])/giu;

function mod97(iban: string): boolean {
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const char of moved) {
    const value = /\d/.test(char) ? char : String(char.charCodeAt(0) - 55);
    for (const digit of value) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

function bankAccounts(text: string): Hit[] {
  const hits: Hit[] = [];
  for (const match of text.matchAll(IBAN)) {
    // The pattern runs on into a capitalised word after the number; the longest prefix that checks out is the IBAN.
    let compact = match[0].replace(/ /g, "").slice(0, 34);
    while (compact.length >= 15 && !mod97(compact)) compact = compact.slice(0, -1);
    if (compact.length < 15) continue;
    hits.push({ kind: "bank-account", index: match.index, excerpt: `${compact.slice(0, 2)}•• ${lastFour(compact)}` });
  }
  for (const match of text.matchAll(ACCOUNT)) {
    hits.push({ kind: "bank-account", index: match.index!, excerpt: `${collapse(match[0].slice(0, match[0].length - match[1]!.length)).replace(/[:#]$/, "").trim()} ${lastFour(match[1]!.replace(/\D/g, ""))}` });
  }
  return hits;
}

const ASSIGNED_SECRET = /(?<![\p{L}])(?:password|passwd|pwd|passcode|senha|api[_ -]?key|secret[_ -]?key|client[_ -]?secret|access[_ -]?token|auth[_ -]?token)\s*[:=]\s*["']?([^\s"']{8,})/giu;
const maskSecret = (value: string) => `${value.slice(0, 4)}••••`;

function credentials(text: string): Hit[] {
  const hits: Hit[] = secretSpans(text).map((span) => ({ kind: "credential", index: span.index, excerpt: maskSecret(span.value) }));
  for (const match of text.matchAll(ASSIGNED_SECRET)) {
    const value = match[1]!;
    if (!/\d/.test(value) || !/\p{L}/u.test(value)) continue;
    hits.push({ kind: "credential", index: match.index!, excerpt: `${match[0].slice(0, match[0].length - value.length).trim()} ${maskSecret(value)}` });
  }
  return hits;
}

const SSN = /(?<![\d-])(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\d-])/g;
const SSN_NAMED = /(?<![\p{L}])(?:ssn|social security(?: number| no\.?)?)\s*[:#]?\s*(\d{9})(?!\d)/giu;
const NINO = /(?<![A-Za-z0-9])(?!BG|GB|NK|KN|TN|NT|ZZ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D](?![A-Za-z0-9])/g;
const CPF = /(?<![\d.])\d{3}\.\d{3}\.\d{3}-\d{2}(?![\d])/g;
const PASSPORT = /(?<![\p{L}])(?:passport|passaporte)(?:\s*(?:no\.?|number|nr\.?|#))?\s*[:#]?\s*([A-Z0-9]{6,9})(?![A-Z0-9])/giu;

function cpfValid(digits: string): boolean {
  if (/^(\d)\1+$/.test(digits)) return false;
  const check = (length: number) => {
    let sum = 0;
    for (let at = 0; at < length; at += 1) sum += Number(digits[at]) * (length + 1 - at);
    const rest = (sum * 10) % 11;
    return (rest === 10 ? 0 : rest) === Number(digits[length]);
  };
  return check(9) && check(10);
}

function governmentIds(text: string): Hit[] {
  const hits: Hit[] = [];
  for (const match of text.matchAll(SSN)) hits.push({ kind: "government-id", index: match.index, excerpt: `•••-••-${match[0].slice(-4)}` });
  for (const match of text.matchAll(SSN_NAMED)) hits.push({ kind: "government-id", index: match.index!, excerpt: `•••-••-${match[1]!.slice(-4)}` });
  for (const match of text.matchAll(NINO)) hits.push({ kind: "government-id", index: match.index, excerpt: `${match[0].slice(0, 2)} •• •• •• ${match[0].slice(-1)}` });
  for (const match of text.matchAll(CPF)) {
    if (cpfValid(match[0].replace(/\D/g, ""))) hits.push({ kind: "government-id", index: match.index, excerpt: `•••.•••.•••-${match[0].slice(-2)}` });
  }
  for (const match of text.matchAll(PASSPORT)) {
    if (/\d/.test(match[1]!)) hits.push({ kind: "government-id", index: match.index!, excerpt: `${collapse(match[0].slice(0, match[0].length - match[1]!.length)).replace(/[:#]$/, "").trim()} ••••${match[1]!.slice(-2)}` });
  }
  return hits;
}

/** Everything in `text` the card warns about, except contact lists, which count across a whole part (contactsIn). */
export function detect(text: string): Hit[] {
  if (!/\d|-----BEGIN/.test(text)) return [];
  return [...financial(text), ...cards(text), ...bankAccounts(text), ...credentials(text), ...governmentIds(text)]
    .sort((a, b) => a.index - b.index);
}

/** The personal email addresses and phone numbers in `text`. */
export function contactsIn(text: string): Array<{ kind: "email" | "phone"; index: number; value: string }> {
  return contactSpans(text);
}

export function maskContact(kind: "email" | "phone", value: string): string {
  if (kind === "phone") return `••• ${value.slice(-4)}`;
  const at = value.indexOf("@");
  return `${value.slice(0, 1)}•••${value.slice(at)}`;
}
