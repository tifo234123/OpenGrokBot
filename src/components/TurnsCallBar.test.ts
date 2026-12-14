// @vitest-environment happy-dom
import { createElement, useReducer } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot, Message } from "@/state/store";

const speechStart = vi.fn(async (_options?: unknown) => {});
const speechStop = vi.fn(async () => {});
let transcripts: Array<(line: { text?: string; partial?: boolean }) => void> = [];
window.ogb = {
  platform: "darwin",
  speechStart,
  speechStop,
  speechFinish: async () => {},
  onSpeechTranscript: (cb: (line: { text?: string; partial?: boolean }) => void) => { transcripts.push(cb); return () => { transcripts = transcripts.filter((one) => one !== cb); }; },
  onSpeechEnd: () => () => {},
} as unknown as typeof window.ogb;

const mode = vi.hoisted(() => ({ advanced: false }));
vi.mock("@/lib/interface-mode", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/interface-mode")>(),
  useAdvancedMode: () => mode.advanced,
}));

const { CallOverlay, CallSlot } = await import("./CallView");
const { BotEditorStore, initialState, reducer } = await import("@/state/store");
const { currentCall, endCall, startCall } = await import("@/lib/call");
const { speaker } = await import("@/lib/tts");
const { clearTurnsCallRowsForTest, localTurnsCall, useTurnsCallRows } = await import("@/lib/turns-call-log");

const voice = speaker as unknown as { set(next: { status: "idle" | "speaking" }): void };
const aloud = async () => {
  await Promise.resolve();
  voice.set({ status: "speaking" });
  voice.set({ status: "idle" });
};
const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
};
function keptRows(): readonly string[] {
  let ids: readonly string[] = [];
  function Rows() {
    ids = useTurnsCallRows("thread-ada").map((row) => row.id);
    return null;
  }
  flushSync(() => root.render(createElement(Rows)));
  return ids;
}

const said = (id: string, text: string, role: "bot" | "user" = "bot"): Message => ({ id, role, kind: "text", text, at: 1 });
const ada = (messages: Message[]): Bot => ({
  id: "ada", threadId: "thread-ada", name: "Ada", title: "", description: "", color: "green",
  notifications: true, unread: false, messages, voice: "voice-1",
  modelSelection: { instanceId: "claude", model: "m" },
});

let root: Root;
let container: HTMLElement;
let speak: ReturnType<typeof vi.spyOn>;
function Page({ bot }: { bot: Bot }) {
  const [state, dispatch] = useReducer(reducer, { ...initialState, bots: [bot] });
  const value = { state, dispatch, flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} };
  return createElement(BotEditorStore, { value, children: createElement(CallOverlay, { bot }) });
}
const show = (bot: Bot) => flushSync(() => root.render(createElement(Page, { bot })));
function Chat({ bot }: { bot: Bot }) {
  const [state, dispatch] = useReducer(reducer, { ...initialState, bots: [bot] });
  const value = { state, dispatch, flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} };
  const slot = (place: "header" | "composer") => createElement("div", { "data-place": place }, createElement(CallSlot, { bot, place }));
  return createElement(BotEditorStore, { value, children: [slot("header"), slot("composer")] });
}
const placed = (place: string) => container.querySelector(`[data-place="${place}"] [data-call-card]`)?.getAttribute("data-call-card");
const bar = () => container.querySelector<HTMLElement>("[data-turns-call-bar]");
const button = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

beforeEach(() => {
  speechStart.mockClear();
  speechStop.mockClear();
  speak = vi.spyOn(speaker, "speak").mockResolvedValue(undefined);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  startCall("ada");
});
afterEach(() => {
  flushSync(() => root.unmount());
  container.remove();
  endCall();
  speak.mockRestore();
  mode.advanced = false;
  clearTurnsCallRowsForTest();
});

describe("a Take turns call as a bar under the chat's header", () => {
  it("shows who, that it listens, and the words heard, with Mute and Hang up, and no full-screen cover", () => {
    show(ada([said("m1", "Hi")]));
    expect(bar()?.dataset.turnsCallBar).toBe("listening");
    expect(bar()?.getAttribute("aria-label")).toBe("Call with Ada");
    expect(bar()?.textContent).toContain("Listening");
    expect(container.querySelector("[data-call-words]")?.textContent).toMatch(/^Say something, or hold .+ to talk$/);
    expect(container.querySelector(".backdrop-blur-sm")).toBeNull();
    expect(speechStart).toHaveBeenCalledTimes(1);
    flushSync(() => transcripts.forEach((cb) => cb({ text: "what's on today", partial: true })));
    expect(container.querySelector("[data-call-words]")?.textContent).toBe("what's on today");
    expect(button("Mute")).not.toBeNull();
    expect(button("Hang up")).not.toBeNull();
  });

  it("mutes: the microphone stops and stays off until unmuted", () => {
    show(ada([]));
    flushSync(() => button("Mute")!.click());
    expect(speechStop).toHaveBeenCalled();
    expect(bar()?.textContent).toContain("Muted");
    expect(button("Unmute")?.getAttribute("aria-pressed")).toBe("true");
    speechStart.mockClear();
    flushSync(() => button("Unmute")!.click());
    expect(speechStart).toHaveBeenCalledTimes(1);
    expect(bar()?.textContent).toContain("Listening");
  });

  it("reads a new reply aloud, never older history loaded above the chat", () => {
    show(ada([said("m1", "Earlier"), said("m2", "Hello", "user")]));
    show(ada([said("old0", "From last week"), said("m1", "Earlier"), said("m2", "Hello", "user")]));
    expect(speak).not.toHaveBeenCalled();
    show(ada([said("old0", "From last week"), said("m1", "Earlier"), said("m2", "Hello", "user"), said("m3", "Here's today.")]));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0]![0]).toBe("Here's today.");
  });

  it("hangs up on Escape, but not when Escape closes a menu", () => {
    show(ada([]));
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    const item = document.createElement("button");
    menu.append(item);
    document.body.append(menu);
    flushSync(() => item.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    expect(currentCall()).toBe("ada");
    flushSync(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    expect(currentCall()).toBeNull();
    menu.remove();
  });

  it("leaves a row on this device when it ends, with what the person said and what the bot said aloud", async () => {
    speak.mockImplementation(aloud);
    show(ada([said("m1", "Hi")]));
    flushSync(() => transcripts.forEach((cb) => cb({ text: "what's on today", partial: false })));
    show(ada([said("m1", "Hi"), said("m2", "Here's today.")]));
    await settle();
    flushSync(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    flushSync(() => root.render(null));
    await settle();
    const ids = keptRows();
    expect(ids).toHaveLength(1);
    expect(localTurnsCall(ids[0]!)?.lines.map((line) => `${line.who}: ${line.text}`)).toEqual(["you: what's on today", "bot: Here's today."]);
  });

  it("keeps no line for a reply whose voice never started", async () => {
    show(ada([said("m1", "Hi")]));
    flushSync(() => transcripts.forEach((cb) => cb({ text: "hello", partial: false })));
    show(ada([said("m1", "Hi"), said("m2", "Here's today.")]));
    await settle();
    expect(speak).toHaveBeenCalledTimes(1);
    flushSync(() => root.render(null));
    await settle();
    const ids = keptRows();
    expect(localTurnsCall(ids[0]!)?.lines.map((line) => line.who)).toEqual(["you"]);
  });

  it("leaves no row for a call where nothing was heard or said", async () => {
    show(ada([said("m1", "Hi")]));
    flushSync(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    flushSync(() => root.render(null));
    await settle();
    expect(keptRows()).toEqual([]);
  });

  it("hangs up and stops the microphone when the chat that shows it goes away", async () => {
    show(ada([]));
    speechStop.mockClear();
    flushSync(() => root.render(null));
    await settle();
    expect(currentCall()).toBeNull();
    expect(speechStop).toHaveBeenCalled();
  });

  it("stops the microphone the moment Hang up is pressed, and says so until the bar has left", () => {
    vi.useFakeTimers();
    try {
      show(ada([]));
      speechStop.mockClear();
      speechStart.mockClear();
      flushSync(() => button("Hang up")!.click());
      expect(speechStop).toHaveBeenCalled();
      expect(speak).not.toHaveBeenCalled();
      expect(currentCall()).toBe("ada");
      expect(container.querySelector("[data-call-words]")?.textContent).toBe("Hanging up…");
      flushSync(() => vi.advanceTimersByTime(300));
      expect(speechStart).not.toHaveBeenCalled();
      expect(currentCall()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a Take turns call in Advanced mode", () => {
  it("is the card over the composer: its status in sight, the lines said, and the transcript button", () => {
    mode.advanced = true;
    show(ada([said("m1", "Hi")]));
    show(ada([said("m1", "Hi"), said("m2", "What's on today?", "user"), said("m3", "Two meetings.")]));
    const card = container.querySelector<HTMLElement>('[data-call-card="advanced"]')!;
    expect(card.dataset.turnsCallBar).toBeDefined();
    expect(card.className).toContain("call-card");
    expect(card.querySelector("[data-call-grabber]")).toBeNull();
    expect(card.querySelector('[role="status"]')!.className).not.toContain("sr-only");
    expect([...card.querySelectorAll("[data-call-line]")].map((line) => line.textContent)).toEqual(["You: What's on today?", "Ada: Two meetings."]);
    flushSync(() => button("Transcript")!.click());
    expect(card.querySelectorAll("[data-call-line]")).toHaveLength(0);
    expect(button("Transcript")!.getAttribute("aria-pressed")).toBe("false");
    expect(button("Hang up")!.className).toBe("call-chip");
  });

  it("sits over the composer, where Simple mode's bar sits under the header, and is drawn once", () => {
    flushSync(() => root.render(createElement(Chat, { bot: ada([]) })));
    expect(placed("header")).toBe("");
    expect(placed("composer")).toBeUndefined();
    flushSync(() => root.render(null));
    mode.advanced = true;
    flushSync(() => root.render(createElement(Chat, { bot: ada([]) })));
    expect(placed("header")).toBeUndefined();
    expect(placed("composer")).toBe("advanced");
  });

  it("says Say something… while it listens, and hangs up at once", () => {
    mode.advanced = true;
    show(ada([]));
    expect(bar()?.textContent).toContain("Listening");
    expect(container.querySelector("[data-call-words]")?.textContent).toBe("Say something…");
    flushSync(() => button("Hang up")!.click());
    expect(currentCall()).toBeNull();
  });
});
