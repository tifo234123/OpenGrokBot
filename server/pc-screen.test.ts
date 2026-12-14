import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callPoint, createPcScreen, displayFraction, PC_CURSOR, PC_CURSOR_REQUEST, PC_FRAME, PC_FRAME_REQUEST, type PcDisplay } from "./pc-screen.ts";
import { localComputerCallQuery } from "./local-computer-guidance.ts";

const PRIMARY: PcDisplay = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, nativeBounds: { x: 0, y: 0, width: 1920, height: 1080 } };
/** A 2560×1440 panel at 150% to the right of the primary: 1707×960 logical. */
const SECOND: PcDisplay = { id: 2, bounds: { x: 1920, y: 0, width: 1707, height: 960 }, nativeBounds: { x: 1920, y: 0, width: 2560, height: 1440 } };

describe("displayFraction", () => {
  it("maps a driver point onto the captured display of two, at 150%", () => {
    expect(displayFraction({ x: 3200, y: 720 }, SECOND)).toEqual({ x: 0.5, y: 0.5 });
    expect(displayFraction({ x: 1920, y: 0 }, SECOND)).toEqual({ x: 0, y: 0 });
    expect(displayFraction({ x: 4480, y: 1440 }, SECOND)).toEqual({ x: 1, y: 1 });
  });
  it("is null for a point on the other display", () => {
    expect(displayFraction({ x: 960, y: 540 }, SECOND)).toBeNull();
    expect(displayFraction({ x: 3200, y: 720 }, PRIMARY)).toBeNull();
  });
});

describe("call points", () => {
  it("carries a click's point and a drag's end to the gate", () => {
    expect(localComputerCallQuery({ params: { name: "click", arguments: { x: 12.4, y: 40 } } })).toMatchObject({ x: "12", y: "40" });
    expect(localComputerCallQuery({ params: { name: "drag", arguments: { x: 1, y: 2, to_x: 300, to_y: 400 } } })).toMatchObject({ x: "300", y: "400" });
    expect(localComputerCallQuery({ params: { name: "type_text", arguments: { text: "hi" } } })).not.toHaveProperty("x");
    expect(callPoint(new URLSearchParams("x=10&y=20"))).toEqual({ x: 10, y: 20 });
    expect(callPoint(new URLSearchParams("x=10"))).toBeNull();
    expect(callPoint(new URLSearchParams("x=a&y=2"))).toBeNull();
  });
});

describe("createPcScreen", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function harness(over: { held?: boolean; visible?: boolean; waiting?: Array<{ botId: string; threadId: string }> } = {}) {
    const state = { held: over.held ?? false, visible: over.visible ?? true, waiting: over.waiting ?? [{ botId: "b", threadId: "t" }] };
    const sent: Array<Record<string, unknown>> = [];
    const frames: unknown[] = [];
    let screen: ReturnType<typeof createPcScreen>;
    const reply = (message: Record<string, unknown>) => {
      if (message.type === PC_FRAME_REQUEST) screen.receive({ type: PC_FRAME, requestId: message.requestId, png: "AAAA", format: "jpeg", display: SECOND, cursor: { x: 0.25, y: 0.5 } });
      if (message.type === PC_CURSOR_REQUEST) screen.receive({ type: PC_CURSOR, requestId: message.requestId, cursor: { x: 0.25, y: 0.5 } });
    };
    screen = createPcScreen({
      post: (message) => { sent.push(message as Record<string, unknown>); queueMicrotask(() => reply(message as Record<string, unknown>)); return true; },
      held: () => state.held, visible: () => state.visible, broadcast: (frame) => frames.push(frame),
      waiting: () => state.waiting, working: () => false, poller: () => undefined, now: () => Date.now(),
    });
    return { screen, sent, frames, state };
  }

  it("shows a waiting card a fresh frame each second and the person's pointer once per move", async () => {
    const { screen, frames } = harness();
    screen.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(frames).toContainEqual({ kind: "screen", botId: "b", threadId: "t", png: "AAAA", mime: "image/jpeg", surface: "computer", place: "local" });
    const pointers = frames.filter((frame) => (frame as { kind: string }).kind === "pointer");
    expect(pointers).toEqual([{ kind: "pointer", botId: "b", threadId: "t", who: "you", x: 0.25, y: 0.5, at: expect.any(Number) }]);
    screen.stop();
  });

  it("captures nothing while the person holds control", async () => {
    const { screen, sent, frames } = harness({ held: true });
    screen.start();
    await vi.advanceTimersByTimeAsync(3000);
    expect(sent).toEqual([]);
    expect(frames).toEqual([]);
    screen.stop();
  });

  it("captures nothing while no window shows the screen", async () => {
    const { screen, sent } = harness({ visible: false });
    screen.start();
    await vi.advanceTimersByTimeAsync(3000);
    expect(sent).toEqual([]);
    screen.stop();
  });

  it("captures nothing without a waiting card or a turn allowed this computer", async () => {
    const { screen, sent } = harness({ waiting: [] });
    screen.start();
    await vi.advanceTimersByTimeAsync(3000);
    expect(sent).toEqual([]);
    screen.stop();
  });

  it("moves the bot's pointer to where a call acted, on the last captured display", async () => {
    const { screen, frames, sent } = harness();
    await screen.capture();
    screen.botActed("b", "t", { x: 3200, y: 720 });
    expect(frames).toContainEqual({ kind: "pointer", botId: "b", threadId: "t", who: "bot", x: 0.5, y: 0.5, at: expect.any(Number) });
    await screen.capture();
    expect(sent.at(-1)).toMatchObject({ type: PC_FRAME_REQUEST, hint: { x: 3200, y: 720 } });
  });

  it("fails a capture the app does not answer, and one whose screen has not changed", async () => {
    const quiet = createPcScreen({ post: () => true, held: () => false, visible: () => true, broadcast: () => {}, waiting: () => [], working: () => false, poller: () => undefined, timeoutMs: 50 });
    const pending = expect(quiet.capture()).rejects.toThrow("could not be captured");
    await vi.advanceTimersByTimeAsync(60);
    await pending;
    const same = createPcScreen({ post: (message) => { queueMicrotask(() => same.receive({ type: PC_FRAME, requestId: (message as { requestId: string }).requestId, unchanged: true })); return true; },
      held: () => false, visible: () => true, broadcast: () => {}, waiting: () => [], working: () => false, poller: () => undefined });
    await expect(same.capture()).rejects.toThrow("has not changed");
  });

  it("ignores messages that are not its answers", () => {
    const { screen } = harness();
    expect(screen.receive({ type: "openmausbot:local-computer" })).toBe(false);
    expect(screen.receive({ type: PC_FRAME })).toBe(false);
  });
});
