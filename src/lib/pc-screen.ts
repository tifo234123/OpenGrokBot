import { useEffect, useState } from "react";
import type { PcMark, PcPointerFrame } from "../../shared/wire";
import { botAccentPalette, SKIN_INK, type AccentBot } from "@/lib/bot-accent";
import { listenLiveFrames } from "@/lib/live-events";
import { parseComputerHelp, type ComputerControlAction } from "@/lib/computer-control";
import { paletteTone } from "@/lib/user-bubble-tone";
import { api, type Message } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";

export type { PcMark };

/** The person's pointer glides to each new place (A13); the bot's travels between the points it acts at (A15). */
export const YOU_GLIDE_MS = 500;
export const BOT_TRAVEL_MAX_MS = 500;

/** The pill grows into the speech bubble and back over this long. */
export const SAY_GROW_MS = 240;
/** A mark draws in, holds, then fades out. */
export const MARK_DRAW_MS = 300;
export const MARK_HOLD_MS = 3000;
export const MARK_FADE_MS = 400;
/** Marks kept per picture; older ones are dropped even if still showing. */
export const MARKS_KEPT = 12;

export interface PcPointer { who: "you" | "bot"; x: number; y: number; at: number; click?: boolean; say?: string; speaking?: boolean }
/** A mark as shown: `id` names it while it lives, `at` is when this view received it. */
export interface PcShownMark { id: string; mark: PcMark; at: number }
export interface PcPointers { you: PcPointer | null; bot: PcPointer | null; marks?: PcShownMark[] }

/** How long the bot's words stay up once it is no longer speaking them: 4s, plus 60ms for each character past 60, at most 10s. */
export function sayHoldMs(text: string): number {
  return Math.min(10_000, 4000 + Math.max(0, text.length - 60) * 60);
}

/** The pointer's fill and the ink on it, as colours: a mono mascot, or a colour this build does not know, draws graphite. */
export function pointerTone(bot: AccentBot): { fill: string; ink: string } {
  const palette = botAccentPalette(bot);
  if (!palette || palette === SKIN_INK) return { fill: "#2b2b30", ink: "#ffffff" };
  const { background, ink } = paletteTone(palette);
  return { fill: background, ink };
}

/** The pointer a frame describes, and the marks it adds to those shown. */
export function applyPointerFrame(now: PcPointers, frame: PcPointerFrame, receivedAt: number): PcPointers {
  const pointer: PcPointer = {
    who: frame.who, x: frame.x, y: frame.y, at: frame.at,
    ...(frame.who === "bot" && frame.click ? { click: true } : {}),
    ...(frame.who === "bot" && typeof frame.say === "string" && frame.say ? { say: frame.say } : {}),
    ...(frame.who === "bot" && typeof frame.speaking === "boolean" ? { speaking: frame.speaking } : {}),
  };
  const added = frame.who === "bot" && Array.isArray(frame.marks)
    ? frame.marks.map((mark, index): PcShownMark => ({ id: `${frame.at}-${index}`, mark, at: receivedAt }))
    : [];
  return {
    ...now,
    [frame.who]: pointer,
    ...(added.length ? { marks: [...(now.marks ?? []), ...added].slice(-MARKS_KEPT) } : {}),
  };
}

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
    const receivedAt = Date.now();
    setPointers((now) => applyPointerFrame(now, frame, receivedAt));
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
