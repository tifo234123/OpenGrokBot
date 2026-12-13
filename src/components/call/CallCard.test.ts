// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CallCard, type CallCardProps } from "./CallCard";
import { callWaveMode } from "./CallWaveform";

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  document.documentElement.dataset.reducedMotion = "true";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
  delete document.documentElement.dataset.reducedMotion;
});

const props = (over: Partial<CallCardProps> = {}): CallCardProps => ({
  label: "Call with Ada", tint: "orange", botName: "Ada", avatar: null, status: "Listening", level: 0, speaking: false, muted: false,
  lines: [{ id: "1", who: "you", text: "Can you share the deck?" }, { id: "2", who: "bot", text: "Heads up, slide 6 has sensitive financials." }],
  mute: { label: "Mute", onClick: vi.fn() }, hangUp: { label: "Hang up", chord: { text: "Esc", aria: "Escape" }, onClick: vi.fn() },
  ...over,
});
const draw = (over: Partial<CallCardProps> = {}) => flushSync(() => root.render(createElement(CallCard, props(over))));
const button = (label: string, within: ParentNode = document) => within.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const screen = () => document.querySelector<HTMLElement>("[data-call-screen]");
const pointer = (target: Element, type: string, clientY: number) =>
  flushSync(() => target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientY })));

describe("CallCard", () => {
  it("is a bar in the bot's colour with the mascot, the voice line and its buttons, and no transcript", () => {
    draw({ live: "and the" });
    const card = host.querySelector<HTMLElement>("[data-call-card]")!;
    expect(card.style.getPropertyValue("--call-tint")).toBe("var(--identity-orange)");
    expect(card.querySelector("[data-wave]")).not.toBeNull();
    expect(card.textContent).not.toContain("slide 6");
    expect(card.querySelector("[data-call-words]")!.textContent).toBe("and the");
    expect(button("Hang up").title).toBe("Hang up (Esc)");
    expect(button("Call settings")).toBeNull();
    expect(screen()).toBeNull();
  });

  it("opens the full screen from its grabber, by click or the down arrow, and hides it again", () => {
    draw();
    const grabber = button("Open the call");
    expect(grabber.getAttribute("aria-expanded")).toBe("false");
    flushSync(() => grabber.click());
    expect(screen()!.getAttribute("role")).toBe("dialog");
    expect(screen()!.textContent).toContain("Ada");
    expect(screen()!.querySelector("[data-call-caption]")!.textContent).toBe("Heads up, slide 6 has sensitive financials.");
    expect(button("Mute", screen()!)).not.toBeNull();
    expect(button("Hang up", screen()!)).not.toBeNull();
    flushSync(() => button("Back to the chat").click());
    expect(screen()).toBeNull();
    flushSync(() => grabber.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
    expect(screen()).not.toBeNull();
  });

  it("opens on a pull down the grabber, never on a click elsewhere on the bar", async () => {
    draw();
    flushSync(() => host.querySelector<HTMLElement>("[data-call-capsule]")!.click());
    expect(screen()).toBeNull();
    const grabber = button("Open the call");
    pointer(grabber, "pointerdown", 100);
    pointer(grabber, "pointermove", 110);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen()).toBeNull();
    pointer(grabber, "pointermove", 160);
    await vi.waitFor(() => expect(screen()).not.toBeNull());
  });

  it("opens the settings under the clock from the gear, hiding the caption", () => {
    draw({ startedAt: Date.now() - 90_000, settings: () => createElement("p", { "data-test-settings": "" }, "Voice") });
    flushSync(() => button("Call settings").click());
    expect(screen()!.querySelector("[data-test-settings]")).not.toBeNull();
    expect(screen()!.querySelector("[data-call-caption]")).toBeNull();
    expect(screen()!.querySelector("[data-call-clock]")!.textContent).toBe("1:30");
    const gear = screen()!.querySelector<HTMLButtonElement>("[data-call-gear]")!;
    expect(gear.getAttribute("aria-expanded")).toBe("true");
    flushSync(() => gear.click());
    expect(screen()!.querySelector("[data-test-settings]")).toBeNull();
    expect(screen()!.querySelector("[data-call-caption]")).not.toBeNull();
  });

  it("presses its own buttons, and shows Mute pressed while muted", () => {
    const mute = vi.fn();
    const end = vi.fn();
    draw({ mute: { label: "Mute", onClick: mute }, hangUp: { label: "Hang up", onClick: end } });
    button("Mute").click();
    expect(mute).toHaveBeenCalledTimes(1);
    draw({ muted: true, mute: { label: "Unmute", onClick: mute }, hangUp: { label: "Hang up", onClick: end } });
    expect(button("Unmute").getAttribute("aria-pressed")).toBe("true");
    flushSync(() => button("Hang up").click());
    expect(end).toHaveBeenCalledTimes(1);
    draw({ ending: true });
    expect(button("Hang up").disabled).toBe(true);
  });

  it("plays the bar out before hanging up when motion is allowed", () => {
    delete document.documentElement.dataset.reducedMotion;
    vi.useFakeTimers();
    try {
      const end = vi.fn();
      draw({ hangUp: { label: "Hang up", onClick: end } });
      flushSync(() => button("Hang up").click());
      expect(host.querySelector("[data-call-leaving]")).not.toBeNull();
      expect(end).not.toHaveBeenCalled();
      vi.advanceTimersByTime(300);
      expect(end).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("callWaveMode", () => {
  it("is dots when quiet, a stroke from a measured voice, and a moving stroke for a voice it only knows is speaking", () => {
    expect(callWaveMode(0, false)).toBe("quiet");
    expect(callWaveMode(0.02, true)).toBe("quiet");
    expect(callWaveMode(0.3, false)).toBe("level");
    expect(callWaveMode(null, true)).toBe("speaking");
    expect(callWaveMode(null, false)).toBe("quiet");
  });
});
