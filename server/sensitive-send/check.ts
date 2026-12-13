// The content check of an outbound send: the message's own text and every file it carries, read here and nowhere else,
// for financial figures, card and bank numbers, keys, government ids and lists of people's contacts. What it cannot
// read (a picture, a damaged or locked file, the part past its size or time limit) is reported, never passed over.
import { extname } from "node:path";

import type { SensitiveCheck, SensitiveFinding, SensitiveSpot, UncheckedReason } from "../../shared/sensitive-check.ts";
import { contactsIn, detect, maskContact } from "./detect.ts";
import { documentSource, presentationSource } from "./office.ts";
import { PdfEncrypted, pdfSource } from "./pdf.ts";
import { csvSource, workbookSource } from "./sheets.ts";
import type { ReadLimits, Source } from "./source.ts";
import { textSource } from "./text.ts";
import { ZipUnreadable } from "./zip.ts";

export interface OutgoingCall {
  slug: string;
  arguments?: unknown;
}

export interface OutgoingFile {
  name: string;
  mime: string;
  bytes: Uint8Array;
}

/** Where a text sits in a call's arguments, to put its copy without the flagged paragraphs back. */
export interface TextEdit {
  call: number;
  path: Array<string | number>;
  text: string;
}

export interface OutgoingCheck {
  check: SensitiveCheck;
  /** Anything found, or anything left unchecked: the send waits on the person whatever the bot's level. */
  mustAsk: boolean;
  /** "Send without it": the bytes to upload in place of each file it changes (by index), and the texts to send. */
  without?: { files: Map<number, Buffer>; texts: TextEdit[] };
}

export const CHECK_LIMITS = {
  /** A file over this is not read; the card says so. */
  maxFileBytes: 15 * 1024 * 1024,
  maxCharsPerSource: 1_000_000,
  /** The whole check, every file included. */
  maxMs: 4_000,
  /** Findings listed on the card; the rest are counted. */
  maxListed: 12,
};

/** Arguments that address the send rather than carry its content: the recipients, ids and links to files. */
const NOT_CONTENT = /^(?:to|cc|bcc|from|sender|recipients?|recipient_\w+|reply_?to|attendees?|guests?|invitees?|participants?|members?|emails?|email_address(?:es)?|user_?ids?|ids?|\w+_ids?|channel|thread|mime_?type|mimetype|s3key|path|file_path|local_path|filepath)$/i;
const HTML = /<\/?(?:p|div|br|html|body|table|span)\b/i;

function textsIn(calls: OutgoingCall[]): TextEdit[] {
  const found: TextEdit[] = [];
  const walk = (node: unknown, call: number, path: Array<string | number>, depth: number) => {
    if (depth > 8) return;
    if (typeof node === "string") {
      if (/[\p{L}\p{N}]/u.test(node)) found.push({ call, path, text: node });
      return;
    }
    if (Array.isArray(node)) return node.forEach((item, index) => walk(item, call, [...path, index], depth + 1));
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) if (!NOT_CONTENT.test(key)) walk(value, call, [...path, key], depth + 1);
  };
  calls.forEach((call, index) => walk(call.arguments, index, [], 0));
  return found;
}

const fieldName = (path: Array<string | number>) => String([...path].reverse().find((part) => typeof part === "string") ?? "text");

type Reader = (file: OutgoingFile, limits: ReadLimits) => Promise<Source> | Source;
const TEXT_EXTENSIONS = new Set([".txt", ".text", ".md", ".markdown"]);
const DATA_EXTENSIONS = new Set([".json", ".yaml", ".yml", ".xml", ".html", ".htm", ".log", ".ini", ".toml", ".sql", ".rtf", ".eml", ".vcf", ".ics"]);
const BINARY = /^(?:image|audio|video|font)\/|^application\/(?:zip|x-7z|x-rar|gzip|x-tar|octet-stream|vnd\.apple)/;

function readerFor(file: OutgoingFile): Reader | null {
  const extension = extname(file.name).toLowerCase();
  const text = (removable: boolean, lines = true): Reader => (one, limits) =>
    textSource(new TextDecoder().decode(one.bytes), { file: one.name }, { removable, lines, scope: one.name, limits });
  switch (extension) {
    case ".pptx": case ".pptm": return (one, limits) => presentationSource(one.bytes, one.name, limits);
    case ".docx": case ".docm": return (one, limits) => documentSource(one.bytes, one.name, limits);
    case ".xlsx": return (one, limits) => workbookSource(one.bytes, one.name, limits, { removable: true });
    case ".xlsm": case ".xls": case ".ods": return (one, limits) => workbookSource(one.bytes, one.name, limits, { removable: false });
    case ".csv": case ".tsv": return (one, limits) => csvSource(new TextDecoder().decode(one.bytes), one.name, limits);
    case ".pdf": return (one, limits) => pdfSource(one.bytes, one.name, limits);
  }
  if (TEXT_EXTENSIONS.has(extension)) return text(true);
  if (DATA_EXTENSIONS.has(extension) || file.mime.startsWith("text/")) return text(false);
  if (BINARY.test(file.mime)) return null;
  const head = file.bytes.subarray(0, 8192);
  return head.includes(0) ? null : text(false);
}

const uncheckedReason = (error: unknown): UncheckedReason =>
  (error instanceof ZipUnreadable && error.encrypted) || error instanceof PdfEncrypted || /password|encrypt/i.test(String((error as Error)?.message))
    ? "encrypted" : "unreadable";

interface Raw {
  finding: Omit<SensitiveFinding, "removable" | "more">;
  source: number;
  parts: Array<string | null>;
  group: string;
}

/** Reads the calls' text and the files, and says what the card shows. Never throws for a file: one it cannot read is
 * listed as unchecked. `now` and `limits` are for tests. */
export async function checkOutgoing(input: { calls: OutgoingCall[]; files: OutgoingFile[]; now?: () => number; limits?: Partial<typeof CHECK_LIMITS> }): Promise<OutgoingCheck> {
  const limits = { ...CHECK_LIMITS, ...input.limits };
  const now = input.now ?? Date.now;
  const deadline = now() + limits.maxMs;
  const readLimits: ReadLimits = { deadline, maxChars: limits.maxCharsPerSource };
  const sources: Array<{ source: Source; file?: number; text?: TextEdit; label: SensitiveSpot }> = [];
  const unchecked: SensitiveCheck["unchecked"] = [];
  const capped: SensitiveCheck["capped"] = [];

  for (const edit of textsIn(input.calls)) {
    const field = fieldName(edit.path);
    const scope = `${edit.call}:${edit.path.join(".")}`;
    sources.push({ source: textSource(edit.text, { field }, { removable: !HTML.test(edit.text), lines: false, scope, limits: readLimits }), text: edit, label: { field } });
  }
  for (const [index, file] of input.files.entries()) {
    if (now() > deadline) {
      capped.push({ file: file.name });
      continue;
    }
    if (file.bytes.byteLength > limits.maxFileBytes) {
      unchecked.push({ file: file.name, reason: "too-large" });
      continue;
    }
    const read = readerFor(file);
    if (!read) {
      unchecked.push({ file: file.name, reason: "unsupported" });
      continue;
    }
    try {
      sources.push({ source: await read(file, { ...readLimits, deadline }), file: index, label: { file: file.name } });
    } catch (error) {
      unchecked.push({ file: file.name, reason: uncheckedReason(error) });
    }
  }

  const raws: Raw[] = [];
  for (const [sourceIndex, { source, label }] of sources.entries()) {
    if (source.capped) capped.push(label);
    const contacts = new Map<string, Array<{ kind: "email" | "phone"; value: string; spot: SensitiveSpot; part: string | null }>>();
    for (const unit of source.units) {
      for (const hit of detect(unit.text)) {
        raws.push({ finding: { kind: hit.kind, spot: unit.spotAt(hit.index), excerpt: hit.excerpt }, source: sourceIndex, parts: [unit.part], group: unit.group });
      }
      for (const contact of contactsIn(unit.text)) {
        const list = contacts.get(unit.scope) ?? [];
        list.push({ kind: contact.kind, value: contact.value, spot: unit.spotAt(contact.index), part: unit.part });
        contacts.set(unit.scope, list);
      }
    }
    for (const [scope, list] of contacts) {
      for (const kind of ["email", "phone"] as const) {
        const mine = list.filter((one) => one.kind === kind);
        const distinct = new Set(mine.map((one) => one.value));
        if (distinct.size < 3) continue;
        raws.push({
          finding: { kind: "contact-list", spot: mine[0]!.spot, excerpt: `${distinct.size} × ${maskContact(kind, mine[0]!.value)}` },
          source: sourceIndex, parts: mine.map((one) => one.part), group: `contacts:${scope}:${kind}`,
        });
      }
    }
  }

  const grouped = new Map<string, { raw: Raw; count: number; parts: Set<string | null> }>();
  for (const raw of raws) {
    const key = `${raw.finding.kind}|${raw.source}|${raw.group}`;
    const entry = grouped.get(key);
    if (entry) {
      entry.count += 1;
      for (const part of raw.parts) entry.parts.add(part);
    } else grouped.set(key, { raw, count: 1, parts: new Set(raw.parts) });
  }
  const entries = [...grouped.values()];
  const findings: SensitiveFinding[] = entries.map(({ raw, count, parts }) => ({
    ...raw.finding,
    ...(count > 1 ? { more: count - 1 } : {}),
    removable: ![...parts].includes(null),
  }));

  let without: OutgoingCheck["without"];
  let removes: SensitiveSpot[] = [];
  if (findings.length && findings.every((finding) => finding.removable)) {
    const bySource = new Map<number, Set<string>>();
    for (const { raw, parts } of entries) {
      const set = bySource.get(raw.source) ?? new Set<string>();
      for (const part of parts) set.add(part!);
      bySource.set(raw.source, set);
    }
    try {
      const files = new Map<number, Buffer>();
      const texts: TextEdit[] = [];
      for (const [index, parts] of bySource) {
        const { source, file, text } = sources[index]!;
        if (!source.without || parts.size >= source.partCount) throw new Error("nothing would be left");
        const copy = await source.without(parts);
        if (file !== undefined) files.set(file, typeof copy === "string" ? Buffer.from(copy, "utf8") : copy);
        if (text) texts.push({ ...text, text: String(copy) });
        removes = removes.concat([...parts].map((part) => source.partSpot(part)));
      }
      without = { files, texts };
    } catch {
      without = undefined;
      removes = [];
    }
  }
  const listed = findings.slice(0, limits.maxListed);
  return {
    check: {
      findings: without ? listed : listed.map((finding) => ({ ...finding, removable: false })),
      ...(findings.length > listed.length ? { more: findings.length - listed.length } : {}),
      unchecked,
      capped,
      removable: Boolean(without),
      removes,
    },
    mustAsk: findings.length > 0 || unchecked.length > 0 || capped.length > 0,
    ...(without ? { without } : {}),
  };
}
