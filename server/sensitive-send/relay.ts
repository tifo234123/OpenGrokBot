// The content check where the connected-apps relay sends: it reads a call's text and files before the card, makes the
// copy "Send without it" sends (written beside nothing of the person's, never over the original), and tells the bot
// what was found in the call's result.
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { connectorCallsIn, outboundCallsIn, type ConnectorCall } from "../../shared/outbound.ts";
import type { PreparedFiles } from "../connector-files.ts";
import type { OutboundHoldAnswer } from "../outbound-hold.ts";
import { checkOutgoing, type OutgoingCheck, type TextEdit } from "./check.ts";
import { sentNote } from "./words.ts";

const UPLOAD = /(?:^|_)UPLOAD(?:_|$)/;

export interface RelayCheck {
  /** The tool the card names: the outbound call, or the upload when only an upload carries files. */
  tool: string;
  result: OutgoingCheck;
}

/** The check of one tools/call frame, or null when it sends nothing and uploads nothing. A frame whose outbound calls
 * carry text, or whose calls upload files, is checked; an upload is how a file reaches a share link. */
export async function checkRelayFrame(frame: unknown, files: Pick<PreparedFiles, "files" | "contents">): Promise<RelayCheck | null> {
  const params = (frame as { method?: unknown; params?: { name?: unknown; arguments?: unknown } } | null);
  if (params?.method !== "tools/call" || typeof params.params?.name !== "string") return null;
  const outbound = outboundCallsIn(params.params.name, params.params.arguments);
  const upload = connectorCallsIn(params.params.name, params.params.arguments).find((call) => UPLOAD.test(call.slug) && files.files.some((file) => file.tool === call.slug));
  const tool = outbound[0]?.slug ?? upload?.slug;
  if (!tool) return null;
  return { tool, result: await checkOutgoing({ calls: outbound, files: files.contents }) };
}

function setAt(target: ConnectorCall | undefined, edit: TextEdit): void {
  if (!target || !edit.path.length) return;
  let node = target.arguments as Record<string | number, unknown> | undefined;
  for (const key of edit.path.slice(0, -1)) node = node?.[key] as Record<string | number, unknown> | undefined;
  if (node && typeof node[edit.path.at(-1)!] === "string") node[edit.path.at(-1)!] = edit.text;
}

/** Under the system's temporary folder, which clears itself: a copy is made for one send and needed only by it. */
export const SENT_COPIES_DIR = join(tmpdir(), "openmausbot-sent-copies");

export interface WithoutCopies {
  /** The frame to send: the files' copies are already swapped in, and the texts are set here. */
  frame(outgoing: unknown): unknown;
  /** Where the copies were written. */
  paths: string[];
}

/** Writes each changed file's copy under `dir` (a folder of its own per send, the file's own name), hands the copies to
 * the upload, and returns how to set the changed texts in the frame that goes out. */
export async function prepareWithout(check: OutgoingCheck, files: Pick<PreparedFiles, "contents" | "replace">, dir = SENT_COPIES_DIR): Promise<WithoutCopies> {
  const paths: string[] = [];
  const without = check.without;
  if (!without) throw new Error("This send has no copy without the flagged parts.");
  if (without.files.size) {
    const folder = join(dir, randomUUID());
    await mkdir(folder, { recursive: true, mode: 0o700 });
    for (const [index, bytes] of without.files) {
      const path = join(folder, basename(files.contents[index]?.name ?? `file-${index}`));
      await writeFile(path, bytes, { mode: 0o600, flag: "wx" });
      files.replace(index, bytes);
      paths.push(path);
    }
  }
  return {
    paths,
    frame(outgoing) {
      if (!without.texts.length) return outgoing;
      const copy = structuredClone(outgoing) as { params: { name: string; arguments?: unknown } };
      const calls = outboundCallsIn(copy.params.name, copy.params.arguments);
      for (const edit of without.texts) setAt(calls[edit.call], edit);
      return copy;
    },
  };
}

/** The relay's answer with a line for the bot after each tool result: what the check found and what the person chose. */
export function withSentNote(bytes: Uint8Array, contentType: string, check: OutgoingCheck, answer: OutboundHoldAnswer, copies: readonly string[]): Uint8Array {
  if (!answer.ok || !check.mustAsk || !answer.approved) return bytes;
  const note = sentNote({ ...check.check, sent: answer.without ? "without" : "anyway" }, copies);
  const add = (frame: unknown) => {
    const content = (frame as { result?: { content?: unknown } } | null)?.result?.content;
    if (!Array.isArray(content)) return false;
    content.push({ type: "text", text: note });
    return true;
  };
  try {
    const text = new TextDecoder().decode(bytes);
    if (/text\/event-stream/i.test(contentType)) {
      let changed = false;
      const lines = text.split("\n").map((line) => {
        if (!line.startsWith("data:") || changed) return line;
        const frame = JSON.parse(line.slice(5));
        if (!add(frame)) return line;
        changed = true;
        return `data: ${JSON.stringify(frame)}`;
      });
      return changed ? new TextEncoder().encode(lines.join("\n")) : bytes;
    }
    const frame = JSON.parse(text);
    return add(frame) ? new TextEncoder().encode(JSON.stringify(frame)) : bytes;
  } catch {
    return bytes;
  }
}
