// Pictures of the person's own computer for its Computer card, thumbnail and full view. Privacy: a frame is captured
// only by the desktop app's main process, over its private utility-process port, and only for a turn that was allowed
// this computer or a card of such a turn that still waits; never while the person holds control, and never while no
// app window is showing. Frames reach this computer's own windows and nothing else.
import { randomUUID } from "node:crypto";
import type { PcMark, PcPointerFrame } from "../shared/wire.ts";

export const PC_FRAME_REQUEST = "openmausbot:pc-frame-request";
export const PC_FRAME = "openmausbot:pc-frame";
export const PC_CURSOR_REQUEST = "openmausbot:pc-cursor-request";
export const PC_CURSOR = "openmausbot:pc-cursor";

/** A card waiting or a bot working shows a fresh picture every second; the turn's own poller covers the rest. */
export const PC_FAST_MS = 1000;
export const PC_MIN_GAP_MS = 500;
export const PC_CURSOR_MS = 100;
export const PC_REQUEST_TIMEOUT_MS = 5000;
/** The newest frame of a turn stays in its chat this long; older ones lose their picture. */
export const PC_FRAME_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export interface PcRect { x: number; y: number; width: number; height: number }
export interface PcPoint { x: number; y: number }
/** `bounds` in the OS's logical units (Electron's DIP), `nativeBounds` in the physical pixels the driver acts in. */
export interface PcDisplay { id: number; bounds: PcRect; nativeBounds: PcRect }
type Reply = { png: string; format: "jpeg" | "png"; display: PcDisplay; cursor: PcPoint | null } | { unchanged: true } | null;

export type { PcPointerFrame };
export type PcScreenFrame = { kind: "screen"; botId: string; threadId: string; png: string; mime: string; surface: "computer"; place: "local" };

/** Where a driver point (physical pixels on the whole desktop) falls on the captured display, as fractions; null off it. */
export function displayFraction(point: PcPoint, display: PcDisplay): PcPoint | null {
  const { x, y, width, height } = display.nativeBounds;
  if (width <= 0 || height <= 0) return null;
  const fx = (point.x - x) / width, fy = (point.y - y) / height;
  return fx < 0 || fy < 0 || fx > 1 || fy > 1 ? null : { x: fx, y: fy };
}

/** The coordinates a computer call acts at, or nothing for a call without them. */
export function callPoint(query: URLSearchParams): PcPoint | null {
  const x = Number(query.get("x")), y = Number(query.get("y"));
  return query.has("x") && query.has("y") && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/** Longest `say` shown beside the bot's pointer; most marks one call draws. */
export const PC_SAY_MAX = 200;
export const PC_MARKS_MAX = 6;

/** A mark as a call gives it, in the driver's pixels like its points. */
export type PcCallMark =
  | { kind: "circle" | "box"; x: number; y: number; width: number; height: number }
  | { kind: "underline" | "arrow"; x: number; y: number; to_x: number; to_y: number };
/** What a call adds to the bot's pointer beside its point. */
export interface PcNote { click?: true; say?: string; marks?: PcCallMark[] }

const finite = (...values: unknown[]) => values.every((value) => typeof value === "number" && Number.isFinite(value));

function callMark(value: unknown): PcCallMark | null {
  if (!value || typeof value !== "object") return null;
  const mark = value as Record<string, unknown>;
  if ((mark.kind === "circle" || mark.kind === "box") && finite(mark.x, mark.y, mark.width, mark.height) && (mark.width as number) > 0 && (mark.height as number) > 0) {
    return { kind: mark.kind, x: mark.x as number, y: mark.y as number, width: mark.width as number, height: mark.height as number };
  }
  if ((mark.kind === "underline" || mark.kind === "arrow") && finite(mark.x, mark.y, mark.to_x, mark.to_y)) {
    return { kind: mark.kind, x: mark.x as number, y: mark.y as number, to_x: mark.to_x as number, to_y: mark.to_y as number };
  }
  return null;
}

/** The click, words and marks a gate query carries; anything malformed is left out. */
export function callNote(query: URLSearchParams): PcNote {
  const say = query.get("say")?.replace(/\s+/g, " ").trim().slice(0, PC_SAY_MAX);
  let marks: PcCallMark[] = [];
  try {
    const parsed: unknown = JSON.parse(query.get("marks") ?? "[]");
    if (Array.isArray(parsed)) marks = parsed.map(callMark).filter((mark): mark is PcCallMark => mark !== null).slice(0, PC_MARKS_MAX);
  } catch {
  }
  return { ...(query.get("press") === "1" ? { click: true as const } : {}), ...(say ? { say } : {}), ...(marks.length ? { marks } : {}) };
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;

/** A call's mark on the captured display, in fractions of it, clipped to it; null when none of it is on that display. */
export function markFraction(mark: PcCallMark, display: PcDisplay): PcMark | null {
  const { x, y, width, height } = display.nativeBounds;
  if (width <= 0 || height <= 0) return null;
  const fx = (value: number) => (value - x) / width, fy = (value: number) => (value - y) / height;
  if (!("to_x" in mark)) {
    const left = clamp01(fx(mark.x)), top = clamp01(fy(mark.y)), right = clamp01(fx(mark.x + mark.width)), bottom = clamp01(fy(mark.y + mark.height));
    return right > left && bottom > top ? { kind: mark.kind, x: round4(left), y: round4(top), width: round4(right - left), height: round4(bottom - top) } : null;
  }
  const from = { x: fx(mark.x), y: fy(mark.y) }, to = { x: fx(mark.to_x), y: fy(mark.to_y) };
  if ([from, to].every((point) => point.x < 0 || point.y < 0 || point.x > 1 || point.y > 1)) return null;
  return { kind: mark.kind, x: round4(clamp01(from.x)), y: round4(clamp01(from.y)), toX: round4(clamp01(to.x)), toY: round4(clamp01(to.y)) };
}

const isRect = (value: unknown): value is PcRect => Boolean(value) && typeof value === "object" &&
  ["x", "y", "width", "height"].every((key) => Number.isFinite((value as Record<string, unknown>)[key]));
const isPoint = (value: unknown): value is PcPoint => Boolean(value) && typeof value === "object" &&
  Number.isFinite((value as PcPoint).x) && Number.isFinite((value as PcPoint).y);

function parseReply(message: Record<string, unknown>): Reply {
  if (message.unchanged === true) return { unchanged: true };
  const display = message.display as Record<string, unknown> | undefined;
  if (typeof message.png !== "string" || !message.png || !display || !Number.isFinite(display.id) || !isRect(display.bounds) || !isRect(display.nativeBounds)) return null;
  return {
    png: message.png, format: message.format === "png" ? "png" : "jpeg",
    display: { id: display.id as number, bounds: display.bounds, nativeBounds: display.nativeBounds },
    cursor: isPoint(message.cursor) ? message.cursor : null,
  };
}

export interface PcScreenDeps {
  /** The desktop app's private port; false when there is none (a server the app did not launch). */
  post(message: object): boolean;
  held(botId: string, threadId: string): boolean;
  /** An app window is showing live screens. */
  visible(): boolean;
  broadcast(frame: PcScreenFrame | PcPointerFrame): void;
  /** Cards of this computer still waiting on the person. */
  waiting(): Array<{ botId: string; threadId: string }>;
  /** The person handed this conversation's step back and its turn now runs. */
  working(threadId: string): boolean;
  /** The running turn's own screen poller, which also leaves the turn's last frame in its chat. */
  poller(threadId: string): { capture(fresh?: boolean): Promise<void> } | undefined;
  now?: () => number;
  timeoutMs?: number;
}

export function createPcScreen(deps: PcScreenDeps) {
  const now = deps.now ?? Date.now;
  const pending = new Map<string, (reply: Record<string, unknown> | null) => void>();
  const turns = new Map<string, string>();
  const lastYou = new Map<string, string>();
  const lastBot = new Map<string, PcPoint>();
  const directAt = new Map<string, number>();
  let display: PcDisplay | null = null;
  let acted: PcPoint | null = null;
  let timers: Array<ReturnType<typeof setInterval>> = [];
  let cursorBusy = false;

  const request = (type: string, body: object = {}): Promise<Record<string, unknown> | null> => new Promise((resolve) => {
    const requestId = randomUUID();
    const timer = setTimeout(() => { pending.delete(requestId); resolve(null); }, deps.timeoutMs ?? PC_REQUEST_TIMEOUT_MS);
    timer.unref?.();
    pending.set(requestId, (reply) => { clearTimeout(timer); pending.delete(requestId); resolve(reply); });
    if (!deps.post({ type, requestId, ...body })) pending.get(requestId)?.(null);
  });

  const fastTargets = (): Array<{ botId: string; threadId: string }> => {
    const seen = new Map<string, string>();
    for (const card of deps.waiting()) seen.set(card.threadId, card.botId);
    for (const [threadId, botId] of turns) if (deps.working(threadId)) seen.set(threadId, botId);
    return [...seen].map(([threadId, botId]) => ({ botId, threadId })).filter((one) => !deps.held(one.botId, one.threadId));
  };

  const pointYou = (targets: Array<{ botId: string; threadId: string }>, cursor: PcPoint | null) => {
    if (!cursor) return;
    const key = `${cursor.x.toFixed(4)},${cursor.y.toFixed(4)}`;
    for (const { botId, threadId } of targets) {
      if (lastYou.get(threadId) === key) continue;
      lastYou.set(threadId, key);
      deps.broadcast({ kind: "pointer", botId, threadId, who: "you", x: cursor.x, y: cursor.y, at: now() });
    }
  };

  /** One frame of this computer, or a throw (the poller keeps its last picture). */
  const capture = async (): Promise<{ png: string; format: string }> => {
    const reply = await request(PC_FRAME_REQUEST, acted ? { hint: acted } : {});
    const frame = reply && parseReply(reply);
    if (!frame) throw new Error("this computer's screen could not be captured");
    if ("unchanged" in frame) throw new Error("this computer's screen has not changed");
    display = frame.display;
    return { png: frame.png, format: frame.format };
  };

  const captureFor = async (botId: string, threadId: string) => {
    const poller = deps.poller(threadId);
    if (poller) return poller.capture();
    if (now() - (directAt.get(threadId) ?? 0) < PC_MIN_GAP_MS) return;
    directAt.set(threadId, now());
    const frame = await capture().catch(() => null);
    if (!frame || deps.held(botId, threadId)) return;
    deps.broadcast({ kind: "screen", botId, threadId, png: frame.png, mime: frame.format === "png" ? "image/png" : "image/jpeg", surface: "computer", place: "local" });
  };

  const frameTick = () => {
    if (!deps.visible()) return;
    for (const { botId, threadId } of fastTargets()) void captureFor(botId, threadId).catch(() => {});
  };

  const cursorTick = async () => {
    if (cursorBusy || !deps.visible()) return;
    const targets = fastTargets();
    if (!targets.length) return;
    cursorBusy = true;
    try {
      const reply = await request(PC_CURSOR_REQUEST);
      pointYou(targets.filter((one) => !deps.held(one.botId, one.threadId)), reply && isPoint(reply.cursor) ? reply.cursor : null);
    } finally {
      cursorBusy = false;
    }
  };

  return {
    /** True when the message was this module's answer from the desktop app. */
    receive(message: unknown): boolean {
      if (!message || typeof message !== "object") return false;
      const answer = message as Record<string, unknown>;
      if ((answer.type !== PC_FRAME && answer.type !== PC_CURSOR) || typeof answer.requestId !== "string") return false;
      pending.get(answer.requestId)?.(answer);
      return true;
    },
    capture,
    /** A turn was allowed this computer: its picture may now be taken. */
    turnStarted(botId: string, threadId: string) { turns.set(threadId, botId); },
    turnEnded(threadId: string) { turns.delete(threadId); lastYou.delete(threadId); lastBot.delete(threadId); directAt.delete(threadId); },
    turnOn: (threadId: string): boolean => turns.has(threadId),
    /** A gated call acted at `point`: the bot's pointer moves there, and the next frame shows that point's display. A call
     * with no point but words or marks shows them at the pointer's last place, or at its first mark. */
    botActed(botId: string, threadId: string, point: PcPoint | null, note: PcNote = {}): void {
      if (point) acted = point;
      if (!display) return;
      const marks = (note.marks ?? []).map((mark) => markFraction(mark, display!)).filter((mark): mark is PcMark => mark !== null);
      const first = marks[0];
      const at = (point && displayFraction(point, display)) ||
        (!point && (note.say || marks.length) ? lastBot.get(threadId) ?? (first && { x: first.x, y: first.y }) : null);
      if (!at) return;
      lastBot.set(threadId, at);
      deps.broadcast({
        kind: "pointer", botId, threadId, who: "bot", x: at.x, y: at.y, at: now(),
        ...(point && note.click ? { click: true } : {}), ...(note.say ? { say: note.say } : {}), ...(marks.length ? { marks } : {}),
      });
    },
    start() {
      if (timers.length) return;
      timers = [setInterval(frameTick, PC_FAST_MS), setInterval(() => void cursorTick(), PC_CURSOR_MS)];
      for (const timer of timers) timer.unref?.();
    },
    stop() { for (const timer of timers) clearInterval(timer); timers = []; },
  };
}

export type PcScreen = ReturnType<typeof createPcScreen>;
