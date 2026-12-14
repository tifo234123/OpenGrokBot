// Pictures of the person's own computer for its Computer card, thumbnail and full view. Privacy: a frame is captured
// only by the desktop app's main process, over its private utility-process port, and only for a turn that was allowed
// this computer or a card of such a turn that still waits; never while the person holds control, and never while no
// app window is showing. Frames reach this computer's own windows and nothing else.
import { randomUUID } from "node:crypto";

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

export type PcPointerFrame = { kind: "pointer"; botId: string; threadId: string; who: "you" | "bot"; x: number; y: number; at: number };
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
    turnEnded(threadId: string) { turns.delete(threadId); lastYou.delete(threadId); directAt.delete(threadId); },
    turnOn: (threadId: string): boolean => turns.has(threadId),
    /** A gated call acted at `point`: the bot's pointer moves there, and the next frame shows that point's display. */
    botActed(botId: string, threadId: string, point: PcPoint): void {
      acted = point;
      const at = display && displayFraction(point, display);
      if (at) deps.broadcast({ kind: "pointer", botId, threadId, who: "bot", x: at.x, y: at.y, at: now() });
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
