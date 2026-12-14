export interface WebSource {
  /** The address to open: no sign-in details, its fragment kept. */
  url: string;
  /** `url` without its fragment: two links to places on one page are one source. */
  page: string;
  title: string;
  host: string;
  /** The address without its scheme and a leading "www.", as the Library lists it. */
  address: string;
}

const WEB_ADDRESS = /^https?:\/\//i;
const BARE_URL = /https?:\/\/[^\s<>[\]"'`]+/gi;
const WORD = /[A-Za-z0-9]/;
const TRAILING = /[.,;:!?*_~…”’»]+$/;
const FENCE = /^[ \t]*(`{3,}|~{3,})/;
const LIST_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])\s/;
const INDENTED = /^(?: {4}| {0,3}\t)/;
/** Longer than any address a reply links to; it bounds the look-ahead for a link's closing bracket. */
const MAX_ADDRESS = 2048;

function withoutCodeSpans(line: string): string {
  if (!line.includes("`")) return line;
  const runs: Array<{ at: number; size: number }> = [];
  for (let at = 0; at < line.length; at++) {
    if (line[at] !== "`") continue;
    let end = at;
    while (line[end] === "`") end++;
    runs.push({ at, size: end - at });
    at = end - 1;
  }
  const closing: number[] = [];
  const later = new Map<number, number>();
  for (let index = runs.length - 1; index >= 0; index--) {
    closing[index] = later.get(runs[index]!.size) ?? -1;
    later.set(runs[index]!.size, index);
  }
  let out = "";
  let cursor = 0;
  for (let index = 0; index < runs.length; index++) {
    const close = closing[index]!;
    if (close < 0) continue;
    const end = runs[close]!.at + runs[close]!.size;
    out += line.slice(cursor, runs[index]!.at) + " ".repeat(end - runs[index]!.at);
    cursor = end;
    index = close;
  }
  return out + line.slice(cursor);
}

function withoutCode(text: string): string {
  let fence: string | null = null;
  let inList = false;
  let inIndented = false;
  let afterBlank = true;
  return text.split("\n").map((line) => {
    const marker = FENCE.exec(line)?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length)) fence = null;
      return "";
    }
    if (marker) {
      fence = marker;
      return "";
    }
    if (!line.trim()) {
      afterBlank = true;
      return "";
    }
    const deep = INDENTED.test(line);
    if (LIST_ITEM.test(line)) inList = true;
    else if (!deep) inList = false;
    inIndented = deep && !inList && (afterBlank || inIndented);
    afterBlank = false;
    return inIndented ? "" : withoutCodeSpans(line);
  }).join("\n");
}

const isSpace = (char: string | undefined) => char === " " || char === "\t" || char === "\n";

function closeWithin(text: string, char: string, from: number, stop: number): number {
  for (let at = from; at < stop; at++) if (text[at] === char) return at;
  return -1;
}

function linkDestination(text: string, from: number): { url: string; end: number } | null {
  const stop = Math.min(text.length, from + MAX_ADDRESS);
  let at = from;
  while (at < stop && isSpace(text[at])) at++;
  let url: string;
  if (text[at] === "<") {
    const close = closeWithin(text, ">", at + 1, stop);
    if (close < 0) return null;
    url = text.slice(at + 1, close);
    if (url.includes("\n")) return null;
    at = close + 1;
  } else {
    const start = at;
    let depth = 0;
    for (; at < stop; at++) {
      const char = text[at];
      if (isSpace(char)) break;
      if (char === "\\") at++;
      else if (char === "(") depth++;
      else if (char === ")" && depth-- === 0) break;
    }
    url = text.slice(start, at).replace(/\\([()\\])/g, "$1");
  }
  while (at < stop && isSpace(text[at])) at++;
  const quote = text[at];
  if (quote === '"' || quote === "'") {
    const close = closeWithin(text, quote, at + 1, stop);
    if (close < 0) return null;
    at = close + 1;
    while (at < stop && isSpace(text[at])) at++;
  }
  return url && text[at] === ")" ? { url, end: at + 1 } : null;
}

interface Picture { from: number; to: number; alt: string }

/** A link's text with each picture in it replaced by that picture's description. Takes those pictures off `pictures`. */
function linkLabel(text: string, from: number, to: number, pictures: Picture[]): string {
  const inside: Picture[] = [];
  while (pictures.length && pictures.at(-1)!.from >= from) inside.unshift(pictures.pop()!);
  let label = "";
  let cursor = from;
  for (const picture of inside) {
    label += text.slice(cursor, picture.from) + picture.alt;
    cursor = picture.to;
  }
  return label + text.slice(cursor, to);
}

function markdownLinks(text: string): { links: Array<{ at: number; url: string; title: string }>; taken: Uint8Array } {
  const links: Array<{ at: number; url: string; title: string }> = [];
  const taken = new Uint8Array(text.length);
  const open: number[] = [];
  const pictures: Picture[] = [];
  let lastLink = -1;
  for (let at = 0; at < text.length; at++) {
    const char = text[at];
    if (char === "\\") at++;
    else if (char === "\n" && text[at + 1] === "\n") open.length = 0;
    else if (char === "[") open.push(at);
    else if (char === "]") {
      const from = open.pop();
      if (from === undefined || text[at + 1] !== "(") continue;
      const destination = linkDestination(text, at + 2);
      if (!destination) continue;
      const title = linkLabel(text, from + 1, at, pictures);
      if (text[from - 1] === "!") {
        pictures.push({ from: from - 1, to: destination.end, alt: title });
        taken.fill(1, from - 1, destination.end);
      } else if (from > lastLink && WEB_ADDRESS.test(destination.url)) {
        links.push({ at: from, url: destination.url, title });
        taken.fill(1, from, destination.end);
        lastLink = from;
      }
      at = destination.end - 1;
    }
  }
  return { links, taken };
}

function bareAddress(found: string): string {
  let url = found;
  for (;;) {
    const trimmed = url.replace(TRAILING, "");
    const unmatched = trimmed.endsWith(")") && trimmed.split(")").length > trimmed.split("(").length;
    const next = unmatched ? trimmed.slice(0, -1) : trimmed;
    if (next === url) return url;
    url = next;
  }
}

export function webSource(url: string, title?: string): WebSource | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:" || !parsed.hostname.includes(".")) return null;
  parsed.username = "";
  parsed.password = "";
  const opened = parsed.href;
  parsed.hash = "";
  const address = `${parsed.host.replace(/^www\./i, "")}${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`;
  const label = title?.replace(/\\(.)/g, "$1").replace(/[*_`]/g, "").trim();
  return { url: opened, page: parsed.href, title: label || address, host: parsed.hostname, address };
}

/** The web pages a reply links to, in the order it names them, each page once; links inside code and the pictures a
 * reply embeds don't count. */
export function webSources(text: string): WebSource[] {
  const prose = withoutCode(text);
  const { links, taken } = markdownLinks(prose);
  const found: Array<{ at: number; source: WebSource }> = [];
  for (const link of links) {
    const source = webSource(link.url, link.title);
    if (source) found.push({ at: link.at, source });
  }
  for (const match of prose.matchAll(BARE_URL)) {
    if (taken[match.index] || WORD.test(prose[match.index - 1] ?? "")) continue;
    const source = webSource(bareAddress(match[0]));
    if (source) found.push({ at: match.index, source });
  }
  const seen = new Set<string>();
  return found.sort((a, b) => a.at - b.at).map((item) => item.source).filter((source) => {
    if (seen.has(source.page)) return false;
    seen.add(source.page);
    return true;
  });
}
