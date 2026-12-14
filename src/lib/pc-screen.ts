import { useEffect, useState } from "react";
import { listenLiveFrames } from "@/lib/live-events";
import { parseComputerHelp, type ComputerControlAction } from "@/lib/computer-control";
import { api, type Message } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";

/** The person's pointer glides to each new place (A13); the bot's travels between the points it acts at (A15). */
export const YOU_GLIDE_MS = 500;
export const BOT_TRAVEL_MAX_MS = 500;

export interface PcPointer { who: "you" | "bot"; x: number; y: number; at: number }
export interface PcPointers { you: PcPointer | null; bot: PcPointer | null }

const frameUrl = (png: string, mime?: string) => `data:${mime ?? "image/png"};base64,${png}`;
/** The newest live frame per conversation, so a view opened from another starts on the picture the person just saw. */
const lastLive = new Map<string, string>();

/** The newest picture of the bot's computer: a live frame, else the last one its chat kept. `still` stands in for both. */
export function usePcFrame(botId: string, threadId?: string, still?: string | null): string | null {
  const kept = useStoreSelector((state) => {
    const rows: readonly Message[] = state.bots.find((bot) => bot.id === botId)?.messages ?? [];
    const row = rows.findLast((one) => one.kind === "screen" && Boolean(one.png));
    return row?.png ? frameUrl(row.png, row.mime) : null;
  });
  const key = `${botId}\u0000${threadId ?? ""}`;
  const [live, setLive] = useState<string | null>(() => lastLive.get(key) ?? null);
  useEffect(() => {
    setLive(lastLive.get(key) ?? null);
    if (still !== undefined) return;
    return listenLiveFrames({ screens: true, onFrame: (frame) => {
      if (frame.kind !== "screen" || frame.botId !== botId || (threadId && frame.threadId !== threadId) || frame.surface === "browser") return;
      const url = frameUrl(frame.png, frame.mime);
      lastLive.delete(key);
      lastLive.set(key, url);
      if (lastLive.size > 8) lastLive.delete(lastLive.keys().next().value!);
      setLive(url);
    } });
  }, [key, botId, threadId, still]);
  return still !== undefined ? still : live ?? kept;
}

export function usePcPointers(botId: string, threadId?: string, initial?: PcPointers): PcPointers {
  const [pointers, setPointers] = useState<PcPointers>(initial ?? { you: null, bot: null });
  useEffect(() => listenLiveFrames({ onFrame: (frame) => {
    if (frame.kind !== "pointer" || frame.botId !== botId || (threadId && frame.threadId !== threadId)) return;
    const pointer: PcPointer = { who: frame.who, x: frame.x, y: frame.y, at: frame.at };
    setPointers((now) => ({ ...now, [frame.who]: pointer }));
  } }), [botId, threadId]);
  return pointers;
}

/** How long the bot's pointer takes to reach its next point: the time between the two calls, never over half a second. */
export function botTravelMs(previous: PcPointer | null, next: PcPointer): number {
  return previous ? Math.max(0, Math.min(BOT_TRAVEL_MAX_MS, next.at - previous.at)) : 0;
}

/** Takes or gives back this conversation's computer; the caller's lease makes the hand-back its own. */
export function requestPcControl(botId: string, threadId: string) {
  return async (action: ComputerControlAction, controlLeaseId?: string) => {
    const snap = await api(`/api/bots/${encodeURIComponent(botId)}/computer/control?threadId=${encodeURIComponent(threadId)}`, {
      method: "POST", body: JSON.stringify({ action, ...(controlLeaseId ? { controlLeaseId } : {}) }),
    }) as { held?: unknown; owned?: unknown; helpReason?: unknown; help?: unknown };
    return { held: snap.held === true, ...(typeof snap.owned === "boolean" ? { owned: snap.owned } : {}),
      helpReason: typeof snap.helpReason === "string" ? snap.helpReason : null, help: parseComputerHelp(snap.help) };
  };
}
