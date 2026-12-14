import { useSyncExternalStore } from "react";

import type { Message } from "@/state/store";

export interface TurnsCallLine {
  at: number;
  who: "you" | "bot";
  text: string;
}

/** A finished Take turns call as this window keeps it. The server has no record of it, and a reload forgets it. */
export interface TurnsCallRecord {
  startedAt: number;
  endedAt: number;
  seconds: number;
  lines: readonly TurnsCallLine[];
}

const LOCAL_ID_PREFIX = "local-turns-";
const MAX_ROWS_PER_THREAD = 50;
const MAX_LINES_PER_CALL = 200;
const NONE: readonly Message[] = [];

interface OpenCall {
  threadId: string | undefined;
  startedAt: number;
  holders: (string | undefined)[];
  lines: TurnsCallLine[];
}

const openCalls = new Map<string, OpenCall>();
const rowsByThread = new Map<string, readonly Message[]>();
const records = new Map<string, TurnsCallRecord>();
const watchers = new Set<() => void>();

/** A row only this window has: no server knows it, so nothing may react to, reply to or report it. */
export function isLocalCallRow(message: Pick<Message, "id">): boolean {
  return message.id.startsWith(LOCAL_ID_PREFIX);
}

export function localTurnsCall(messageId: string): TurnsCallRecord | undefined {
  return records.get(messageId);
}

export function turnsCallStartedAt(botId: string): number | undefined {
  return openCalls.get(botId)?.startedAt;
}

/** Whether a view of this conversation still shows the bot's call. */
export function turnsCallHeld(botId: string, threadId: string | undefined): boolean {
  return Boolean(openCalls.get(botId)?.holders.includes(threadId));
}

/** Every view showing a bot's call joins the same call: its row goes to the conversation the first view showed. */
export function joinTurnsCall(botId: string, threadId: string | undefined, startedAt: number): void {
  const call = openCalls.get(botId);
  if (call) call.holders.push(threadId);
  else openCalls.set(botId, { threadId, startedAt, holders: [threadId], lines: [] });
}

export function noteTurnsCallLine(botId: string, who: TurnsCallLine["who"], text: string, at = Date.now()): void {
  const call = openCalls.get(botId);
  const said = text.trim();
  if (!call || !said) return;
  call.lines.push({ at, who, text: said });
  if (call.lines.length > MAX_LINES_PER_CALL) call.lines.splice(0, call.lines.length - MAX_LINES_PER_CALL);
}

/** The call is over once no view has shown it for a whole microtask: a view that only moved keeps it open. A call where
 * nothing was said leaves no row. */
export function leaveTurnsCall(botId: string, threadId: string | undefined, keepRow: (threadId: string) => boolean = () => true): void {
  const call = openCalls.get(botId);
  if (!call) return;
  const held = call.holders.indexOf(threadId);
  if (held >= 0) call.holders.splice(held, 1);
  if (call.holders.length) return;
  queueMicrotask(() => {
    if (call.holders.length || openCalls.get(botId) !== call) return;
    openCalls.delete(botId);
    if (!call.threadId || !call.lines.length || !keepRow(call.threadId)) return;
    writeRow(botId, call.threadId, call, Date.now());
  });
}

function writeRow(botId: string, threadId: string, call: OpenCall, endedAt: number): void {
  const id = `${LOCAL_ID_PREFIX}${botId}-${call.startedAt}`;
  records.set(id, { startedAt: call.startedAt, endedAt, seconds: Math.max(0, Math.round((endedAt - call.startedAt) / 1000)), lines: call.lines });
  const rows = [...(rowsByThread.get(threadId) ?? NONE).filter((row) => row.id !== id), { id, role: "bot", kind: "call", at: endedAt } satisfies Message];
  for (const dropped of rows.splice(0, Math.max(0, rows.length - MAX_ROWS_PER_THREAD))) records.delete(dropped.id);
  rowsByThread.set(threadId, rows);
  for (const watcher of Array.from(watchers)) watcher();
}

export function useTurnsCallRows(threadId: string | undefined): readonly Message[] {
  const rows = () => (threadId ? rowsByThread.get(threadId) ?? NONE : NONE);
  return useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    rows,
    rows,
  );
}

/** The chat's rows with each kept call placed by when it ended. */
export function withTurnsCallRows<T extends Pick<Message, "at">>(messages: T[], rows: readonly T[]): T[] {
  if (!rows.length) return messages;
  const merged = [...messages];
  for (const row of rows) {
    const after = merged.findIndex((message) => message.at > row.at);
    merged.splice(after < 0 ? merged.length : after, 0, row);
  }
  return merged;
}

export function clearTurnsCallRowsForTest(): void {
  openCalls.clear();
  rowsByThread.clear();
  records.clear();
}
