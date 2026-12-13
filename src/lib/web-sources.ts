export interface WebSource {
  url: string;
  title: string;
  host: string;
  /** The address without its scheme and a leading "www.", as the Library lists it. */
  address: string;
}

const MARKDOWN_LINK = /(!?)\[((?:[^\]\\]|\\.)*)\]\(\s*<?(https?:\/\/[^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/gi;
const BARE_URL = /\bhttps?:\/\/[^\s<>()[\]"'`]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

function withoutCode(text: string): string {
  let fence: string | null = null;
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
    return line.replace(/`[^`]*`/g, (code) => " ".repeat(code.length));
  }).join("\n");
}

export function webSource(url: string, title?: string): WebSource | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:" || !parsed.hostname.includes(".")) return null;
  const address = `${parsed.hostname.replace(/^www\./i, "")}${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`;
  const label = title?.replace(/\\(.)/g, "$1").replace(/[*_`]/g, "").trim();
  return { url: parsed.href, title: label || address, host: parsed.hostname, address };
}

/** The web pages a reply links to, in the order it names them, each once; links inside code and images don't count. */
export function webSources(text: string): WebSource[] {
  const prose = withoutCode(text);
  const found: Array<{ at: number; source: WebSource }> = [];
  const linked = prose.replace(MARKDOWN_LINK, (whole, image: string, title: string, url: string, at: number) => {
    const source = image ? null : webSource(url, title);
    if (source) found.push({ at, source });
    return " ".repeat(whole.length);
  });
  for (const match of linked.matchAll(BARE_URL)) {
    const source = webSource(match[0].replace(TRAILING_PUNCTUATION, ""));
    if (source) found.push({ at: match.index, source });
  }
  const seen = new Set<string>();
  return found.sort((a, b) => a.at - b.at).map((item) => item.source).filter((source) => {
    if (seen.has(source.url)) return false;
    seen.add(source.url);
    return true;
  });
}
