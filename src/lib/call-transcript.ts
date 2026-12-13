import type { Message } from "@/state/store";

/** One line of a call's live transcript: the person's on one side, the bot's on the other. */
export interface CallLine {
  id: string;
  who: "you" | "bot";
  text: string;
}

export const CALL_LINES_SHOWN = 4;

/** A Take turns call's lines: what was sent and answered in the chat since the call began, newest last. */
export function turnsCallLines(messages: readonly Message[], before: ReadonlySet<string>, max = CALL_LINES_SHOWN): CallLine[] {
  const lines: CallLine[] = [];
  for (const message of messages) {
    if (before.has(message.id) || message.kind !== "text" || !message.text?.trim()) continue;
    if (message.role === "user" && message.automated) continue;
    lines.push({ id: message.id, who: message.role === "user" ? "you" : "bot", text: message.text.trim() });
  }
  return lines.slice(-max);
}

/** A Live call's transcript, folded from the words it hears and the voice's captions as they stream in. */
export interface LiveTranscript {
  lines: CallLine[];
  heard: string;
  caption: string;
  /** The caption as it stood when the person last started talking: the voice's answer is what follows it. */
  base: string;
  next: number;
}

export const EMPTY_LIVE_TRANSCRIPT: LiveTranscript = { lines: [], heard: "", caption: "", base: "", next: 0 };

/** What the caption added after `base`. The caption keeps only its last few hundred characters, so `base` may have lost
 * its start: the answer then follows the longest end of `base` the caption still begins with. */
export function captionSince(caption: string, base: string): string {
  if (!base) return caption;
  if (caption.startsWith(base)) return caption.slice(base.length);
  for (let length = Math.min(base.length, caption.length); length > 0; length -= 1) {
    if (caption.startsWith(base.slice(base.length - length))) return caption.slice(length);
  }
  return caption;
}

function upsert(lines: CallLine[], who: CallLine["who"], text: string, id: () => string, max: number): CallLine[] {
  const last = lines.at(-1);
  if (last?.who === who) return [...lines.slice(0, -1), { ...last, text }];
  return [...lines, { id: id(), who, text }].slice(-max);
}

export function foldLiveTranscript(state: LiveTranscript, now: { heard: string; caption: string }, max = CALL_LINES_SHOWN): LiveTranscript {
  let { lines, base, next } = state;
  const id = () => `live-${next++}`;
  const heard = now.heard.trim();
  if (heard && now.heard !== state.heard) {
    const continuing = state.heard.trim() !== "" && lines.at(-1)?.who === "you";
    if (!continuing) base = now.caption;
    lines = continuing ? upsert(lines, "you", heard, id, max) : [...lines, { id: id(), who: "you" as const, text: heard }].slice(-max);
  }
  if (now.caption !== state.caption) {
    const said = captionSince(now.caption, base).trim();
    if (said) lines = upsert(lines, "bot", said, id, max);
  }
  return lines === state.lines && base === state.base && now.heard === state.heard && now.caption === state.caption
    ? state
    : { lines, heard: now.heard, caption: now.caption, base, next };
}
