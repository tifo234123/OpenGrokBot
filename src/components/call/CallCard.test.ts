// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CallCard, type CallCardProps, type CallSettingsControls } from "./CallCard";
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
  label: "Call with Ada", tint: "orange", botName: "Ada", avatar: null, announce: "Listening", level: 0, speaking: false, muted: false,
  lines: [{ id: "1", who: "you", text: "Can you share the deck?" }, { id: "2", who: "bot", text: "Heads up, slide 6 has sensitive financials." }],
  mute: { label: "Mute", onClick: vi.fn() }, hangUp: { label: "Hang up", chord: { text: "Esc", aria: "Escape" }, onClick: vi.fn() },
  ...over,
});
const draw = (over: Partial<CallCardProps> = {}) => flushSync(() => root.render(createElement(CallCard, props(over))));
const button = (label: string, within: ParentNode = document) => within.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const screen = () => document.querySelector<HTMLElement>("[data-call-screen]");
const words = () => host.querySelector<HTMLElement>("[data-call-words]")!;
const statuses = () => [...document.querySelectorAll('[role="status"]')];
const pointer = (target: Element, type: string, clientY: number) =>
  flushSync(() => target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientY })));
const key = (target: Element, name: string) =>
  flushSync(() => target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
const withMotion = (run: () => void) => {
  delete document.documentElement.dataset.reducedMotion;
  vi.useFakeTimers();
  try {
    run();
  } finally {
    vi.useRealTimers();
  }
};

describe("CallCard", () => {
  it("is a bar in the bot's colour with the mascot, the voice line and its buttons, and no transcript", () => {
    draw({ live: "and the" });
    const card = host.querySelector<HTMLElement>("[data-call-card]")!;
    expect(card.style.getPropertyValue("--call-tint")).toBe("var(--identity-orange)");
    expect(card.querySelector("[data-wave]")).not.toBeNull();
    expect(card.textContent).not.toContain("slide 6");
    expect(words().textContent).toBe("and the");
    expect(button("Hang up").title).toBe("Hang up (Esc)");
    expect(button("Call settings")).toBeNull();
    expect(screen()).toBeNull();
  });

  it("shows its state under the bar in plain sight: the words heard first, then the state, then the hint", () => {
    draw({ announce: "Working", state: "Working", hint: "Say something…" });
    expect(words().textContent).toBe("Working");
    expect(words().className).not.toContain("sr-only");
    expect(words().getAttribute("aria-hidden")).toBe("true");
    draw({ hint: "Release Ctrl+Alt to send…" });
    expect(words().textContent).toBe("Release Ctrl+Alt to send…");
    expect(words().getAttribute("aria-hidden")).toBeNull();
    draw({ state: "Muted", live: "and the", hint: "Say something…" });
    expect(words().textContent).toBe("and the");
  });

  it("announces its state in one live region, on the bar or on the open screen, never both", () => {
    draw({ announce: "Connecting…", state: "Connecting…", startedAt: null });
    expect(statuses().map((status) => status.textContent)).toEqual(["Connecting…"]);
    expect(host.contains(statuses()[0]!)).toBe(true);
    flushSync(() => button("Open the call").click());
    expect(statuses().map((status) => status.textContent)).toEqual(["Connecting…"]);
    expect(screen()!.contains(statuses()[0]!)).toBe(true);
    expect(screen()!.querySelector("[data-call-clock]")!.textContent).toBe("Connecting…");
    draw({ announce: "Working", state: "Working", startedAt: Date.now() - 90_000 });
    expect(screen()!.querySelector("[data-call-clock]")!.textContent).toBe("1:30");
    expect(screen()!.querySelector("[data-call-state]")!.textContent).toBe("Working");
    expect(statuses().map((status) => status.textContent)).toEqual(["Working"]);
    expect(statuses()[0]!.contains(screen()!.querySelector("[data-call-clock]"))).toBe(false);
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

  it("hides the screen on Escape without hanging up, and gives focus back to the grabber", () => {
    const end = vi.fn();
    draw({ hangUp: { label: "Hang up", chord: { text: "Esc", aria: "Escape" }, onClick: end } });
    const grabber = button("Open the call");
    grabber.focus();
    flushSync(() => grabber.click());
    const onScreen = button("Hang up", screen()!);
    expect(onScreen.title).toBe("Hang up");
    expect(onScreen.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(button("Hang up", host).getAttribute("aria-keyshortcuts")).toBe("Escape");
    key(button("Mute", screen()!), "Escape");
    expect(screen()).toBeNull();
    expect(end).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(grabber);
  });

  it("retracts the screen over 450ms when motion is allowed", () => {
    withMotion(() => {
      draw();
      flushSync(() => button("Open the call").click());
      flushSync(() => button("Back to the chat").click());
      expect(screen()!.dataset.callScreen).toBe("closing");
      flushSync(() => vi.advanceTimersByTime(449));
      expect(screen()).not.toBeNull();
      flushSync(() => vi.advanceTimersByTime(1));
      expect(screen()).toBeNull();
    });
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

  it("returns focus to the screen's gear when the settings close themselves or a press lands outside them", () => {
    const settings = ({ close }: CallSettingsControls) => createElement("button", { type: "button", "data-test-done": "", onClick: close }, "Done");
    draw({ settings });
    flushSync(() => button("Call settings").click());
    const gear = screen()!.querySelector<HTMLButtonElement>("[data-call-gear]")!;
    const done = screen()!.querySelector<HTMLButtonElement>("[data-test-done]")!;
    done.focus();
    flushSync(() => done.click());
    expect(screen()!.querySelector("[data-test-done]")).toBeNull();
    expect(document.activeElement).toBe(gear);
    key(gear, "Escape");
    expect(screen()).toBeNull();

    flushSync(() => button("Call settings").click());
    const again = screen()!.querySelector<HTMLButtonElement>("[data-call-gear]")!;
    screen()!.querySelector<HTMLButtonElement>("[data-test-done]")!.focus();
    pointer(screen()!.querySelector("[data-test-done]")!, "pointerdown", 0);
    expect(screen()!.querySelector("[data-test-done]")).not.toBeNull();
    pointer(screen()!.querySelector("h2")!, "pointerdown", 0);
    expect(screen()!.querySelector("[data-test-done]")).toBeNull();
    expect(document.activeElement).toBe(again);
  });

  it("takes the screen away before a setting opens elsewhere, without waiting for the retraction or moving focus to the grabber", () => {
    withMotion(() => {
      const elsewhere = vi.fn(() => {
        expect(screen()).toBeNull();
        document.body.focus();
      });
      const settings = ({ leave }: CallSettingsControls) => createElement("button", { type: "button", "data-test-voice": "", onClick: () => leave(elsewhere) }, "Voice");
      draw({ settings });
      flushSync(() => button("Call settings").click());
      flushSync(() => screen()!.querySelector<HTMLButtonElement>("[data-test-voice]")!.click());
      expect(elsewhere).toHaveBeenCalledTimes(1);
      const focused = document.activeElement;
      flushSync(() => vi.advanceTimersByTime(1_000));
      expect(document.activeElement).toBe(focused);
      expect(document.activeElement).not.toBe(button("Open the call"));
    });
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

  it("hangs up at once and stays in sight when its owner ends the call itself", () => {
    withMotion(() => {
      const end = vi.fn();
      draw({ hangUp: { label: "Hang up", onClick: end } });
      flushSync(() => button("Hang up").click());
      expect(end).toHaveBeenCalledTimes(1);
      expect(host.querySelector("[data-call-leaving]")).toBeNull();
      draw({ ending: true, announce: "Hanging up…", state: "Hanging up…" });
      expect(words().textContent).toBe("Hanging up…");
    });
  });

  it("silences the call at once, says it is hanging up, and hangs up when the bar has left", () => {
    withMotion(() => {
      const end = vi.fn();
      const silence = vi.fn();
      draw({ hangUp: { label: "Hang up", onClick: end, silence } });
      flushSync(() => button("Hang up").click());
      expect(silence).toHaveBeenCalledTimes(1);
      expect(host.querySelector("[data-call-leaving]")).not.toBeNull();
      expect(words().textContent).toBe("Hanging up…");
      expect(statuses().map((status) => status.textContent)).toEqual(["Hanging up…"]);
      expect(end).not.toHaveBeenCalled();
      vi.advanceTimersByTime(300);
      expect(end).toHaveBeenCalledTimes(1);
    });
  });

  it("drops a pending hang-up when it unmounts first", () => {
    withMotion(() => {
      const end = vi.fn();
      draw({ hangUp: { label: "Hang up", onClick: end, silence: vi.fn() } });
      flushSync(() => button("Hang up").click());
      flushSync(() => root.render(null));
      vi.advanceTimersByTime(1_000);
      expect(end).not.toHaveBeenCalled();
    });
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
