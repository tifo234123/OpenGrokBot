import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callNote, callPoint, createPcScreen, displayFraction, markFraction, PC_CURSOR, PC_CURSOR_REQUEST, PC_FRAME, PC_FRAME_REQUEST, type PcDisplay } from "./pc-screen.ts";
import { localComputerCallQuery, showOnScreenRelay } from "./local-computer-guidance.ts";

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

describe("call notes", () => {
  it("marks a click, and only a click, for the ripple", () => {
    expect(localComputerCallQuery({ params: { name: "click", arguments: { x: 12, y: 40 } } })).toEqual({ x: "12", y: "40", press: "1" });
    expect(localComputerCallQuery({ params: { name: "double_click", arguments: { x: 1, y: 2 } } })).toEqual({ x: "1", y: "2", press: "1" });
    expect(localComputerCallQuery({ params: { name: "scroll", arguments: { x: 1, y: 2 } } })).toEqual({ x: "1", y: "2" });
    expect(localComputerCallQuery({ params: { name: "click", arguments: { element_token: "e1" } } })).toEqual({});
  });

  it("carries show_on_screen's words, point and marks to the gate, and answers it without the driver", async () => {
    const marks = [{ kind: "circle", x: 10, y: 20, width: 30, height: 40 }];
    expect(localComputerCallQuery({ params: { name: "show_on_screen", arguments: { say: "  Type the code here. ", x: 5.6, y: 7, marks } } }))
      .toEqual({ x: "6", y: "7", say: "Type the code here.", marks: '[{"kind":"circle","x":10,"y":20,"width":30,"height":40}]' });
    expect(localComputerCallQuery({ params: { name: "show_on_screen", arguments: {} } })).toEqual({});
    expect(await showOnScreenRelay({ name: "show_on_screen", arguments: {} })).toEqual({ content: [{ type: "text", text: "Shown on the person's screen." }] });
    expect(showOnScreenRelay({ name: "click", arguments: {} })).toBeNull();
  });

  it("reads a gate query's click, words and marks, leaving out what is malformed", () => {
    const query = new URLSearchParams({
      press: "1", say: " Here\n is  the field ",
      marks: JSON.stringify([{ kind: "box", x: 1, y: 2, width: 3, height: 4 }, { kind: "arrow", x: 1, y: 2, to_x: 5, to_y: 6 }, { kind: "star", x: 1, y: 1 }, { kind: "box", x: 1, y: 2, width: -3, height: 4 }]),
    });
    expect(callNote(query)).toEqual({
      click: true, say: "Here is the field",
      marks: [{ kind: "box", x: 1, y: 2, width: 3, height: 4 }, { kind: "arrow", x: 1, y: 2, to_x: 5, to_y: 6 }],
    });
    expect(callNote(new URLSearchParams("marks=%7Bnot"))).toEqual({});
    expect(callNote(new URLSearchParams({ say: "x".repeat(300) })).say).toHaveLength(200);
  });

  it("puts a mark on the captured display in fractions, clipped to it, and drops one off it", () => {
    expect(markFraction({ kind: "box", x: 2560, y: 360, width: 1280, height: 360 }, SECOND)).toEqual({ kind: "box", x: 0.25, y: 0.25, width: 0.5, height: 0.25 });
    expect(markFraction({ kind: "circle", x: 4000, y: 1200, width: 1000, height: 1000 }, SECOND)).toEqual({ kind: "circle", x: 0.8125, y: 0.8333, width: 0.1875, height: 0.1667 });
    expect(markFraction({ kind: "underline", x: 2560, y: 720, to_x: 3840, to_y: 720 }, SECOND)).toEqual({ kind: "underline", x: 0.25, y: 0.5, toX: 0.75, toY: 0.5 });
    expect(markFraction({ kind: "box", x: 0, y: 0, width: 100, height: 100 }, SECOND)).toBeNull();
    expect(markFraction({ kind: "arrow", x: 0, y: 0, to_x: 10, to_y: 10 }, SECOND)).toBeNull();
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

  it("sends the bot's click, words and marks with its pointer, and words alone where it last was", async () => {
    const { screen, frames } = harness();
    await screen.capture();
    screen.botActed("b", "t", { x: 3200, y: 720 }, { click: true, say: "Verify is here.", marks: [{ kind: "box", x: 2560, y: 360, width: 1280, height: 360 }] });
    expect(frames.at(-1)).toEqual({
      kind: "pointer", botId: "b", threadId: "t", who: "bot", x: 0.5, y: 0.5, at: expect.any(Number),
      click: true, say: "Verify is here.", marks: [{ kind: "box", x: 0.25, y: 0.25, width: 0.5, height: 0.25 }],
    });
    screen.botActed("b", "t", null, { say: "Now the code." });
    expect(frames.at(-1)).toEqual({ kind: "pointer", botId: "b", threadId: "t", who: "bot", x: 0.5, y: 0.5, at: expect.any(Number), say: "Now the code." });
    const count = frames.length;
    screen.botActed("b", "t", null, {});
    expect(frames).toHaveLength(count);
  });

  it("shows a first note with no point at its first mark", async () => {
    const { screen, frames } = harness();
    await screen.capture();
    screen.botActed("b", "t2", null, { marks: [{ kind: "underline", x: 2560, y: 720, to_x: 3840, to_y: 720 }] });
    expect(frames.at(-1)).toMatchObject({ who: "bot", threadId: "t2", x: 0.25, y: 0.5 });
    expect(frames.at(-1)).not.toHaveProperty("click");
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
