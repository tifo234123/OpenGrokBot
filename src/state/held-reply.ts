import { useEffect, useMemo, useState } from "react";
import type { Message } from "@/state/store";
import { isLiveReply, LIVE_ID, liveReplies } from "./live-reply";

/** Simple mode keeps a streaming reply off the page this long after its first words, so a short one lands whole. */
export const REPLY_HOLD_MS = 2000;

const MAX_DRAWN = 200;
/** Live row ids that have been on the page, and the saved replies that took their place. */
const drawnLive = new Set<string>();

/** Whether `message` (a saved reply in `threadId`) was already on the page as a live row; one that was held lands with
 * the fade. */
export function drewLive(threadId: string, message: Pick<Message, "id" | "itemId">): boolean {
  if (drawnLive.has(message.id)) return true;
  const item = liveReplies(threadId).find((one) => one.savedAs === message.id || (message.itemId !== undefined && one.itemId === message.itemId));
  if (item === undefined || !drawnLive.has(`${LIVE_ID}${item.key}`)) return false;
  // The live item is dropped once the transcript draws its saved message; the answer must not change after that.
  remember(message.id);
  return true;
}

function remember(id: string): void {
  if (drawnLive.has(id)) return;
  drawnLive.add(id);
  if (drawnLive.size > MAX_DRAWN) drawnLive.delete(drawnLive.values().next().value!);
}

/** `rows` without the live rows still inside their hold, given the time `now`; the drawn ones are remembered. */
export function releasedRows(rows: readonly Message[], now: number): Message[] {
  const out = rows.filter((row) => !isLiveReply(row) || now - row.at >= REPLY_HOLD_MS);
  for (const row of out) {
    if (isLiveReply(row)) remember(row.id);
  }
  return out;
}

/** The rows to draw: in Simple mode (`hold`), a live row waits out `REPLY_HOLD_MS` from its first words. */
export function useHeldReplies(hold: boolean, rows: Message[]): Message[] {
  const [now, setNow] = useState(() => Date.now());
  const due = hold ? rows.filter(isLiveReply).map((row) => row.at + REPLY_HOLD_MS).filter((at) => at > now) : [];
  const next = due.length ? Math.min(...due) : undefined;
  useEffect(() => {
    if (next === undefined) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, next - Date.now()));
    return () => clearTimeout(timer);
  }, [next]);
  return useMemo(() => hold ? releasedRows(rows, now) : rows, [hold, rows, now]);
}
