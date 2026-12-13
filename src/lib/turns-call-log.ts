// Take turns calls have no server record (only Live calls write one), so each finished call's row lives in this window's
// memory: it shows in the chat, marked as kept on this device, and opens its transcript until the app reloads. Nothing is
// sent or stored.
import { useSyncExternalStore } from "react";

import type { Message } from "@/state/store";

export interface TurnsCallSpokenLine {
  at: number;
  text: string;
}

export interface TurnsCallRecord {
  startedAt: number;
  endedAt: number;
  seconds: number;
  spoken: readonly TurnsCallSpokenLine[];
}

const LOCAL_ID_PREFIX = "local-turns-";
const rowsByThread = new Map<string, readonly Message[]>();
const records = new Map<string, TurnsCallRecord>();
const watchers = new Set<() => void>();
const NONE: readonly Message[] = [];

/** A row only this window has: no server knows it, so nothing may react to, reply to or report it. */
export function isLocalCallRow(message: Pick<Message, "id">): boolean {
  return message.id.startsWith(LOCAL_ID_PREFIX);
}

export function localTurnsCall(messageId: string): TurnsCallRecord | undefined {
  return records.get(messageId);
}

export function recordTurnsCall({ botId, threadId, startedAt, endedAt, spoken }: {
  botId: string;
  threadId: string;
  startedAt: number;
  endedAt: number;
  spoken: readonly TurnsCallSpokenLine[];
}): void {
  const id = `${LOCAL_ID_PREFIX}${botId}-${startedAt}`;
  records.set(id, { startedAt, endedAt, seconds: Math.max(0, Math.round((endedAt - startedAt) / 1000)), spoken: spoken.map((line) => ({ ...line })) });
  const row: Message = { id, role: "bot", kind: "call", at: endedAt };
  rowsByThread.set(threadId, [...(rowsByThread.get(threadId) ?? NONE), row]);
  for (const watcher of Array.from(watchers)) watcher();
}

export function useTurnsCallRows(threadId: string | undefined): readonly Message[] {
  return useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    () => (threadId ? rowsByThread.get(threadId) ?? NONE : NONE),
    () => NONE,
  );
}

/** The chat's rows with each recorded call placed by when it ended. */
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
  rowsByThread.clear();
  records.clear();
}
