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
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

const props = (over: Partial<CallCardProps> = {}): CallCardProps => ({
  label: "Call with Ada", tint: "orange", botName: "Ada", avatar: null, status: "Listening", level: 0, speaking: false, muted: false,
  lines: [{ id: "1", who: "you", text: "Can you share the deck?" }, { id: "2", who: "bot", text: "Heads up, slide 6 has sensitive financials." }],
  mute: { label: "Mute", onClick: vi.fn() }, hangUp: { label: "Hang up", chord: { text: "Esc", aria: "Escape" }, onClick: vi.fn() },
  ...over,
});
const draw = (over: Partial<CallCardProps> = {}) => flushSync(() => root.render(createElement(CallCard, props(over))));
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

describe("CallCard", () => {
  it("takes the bot's colour and shows the person's lines on one side and the bot's on the other", () => {
    draw();
    const card = host.querySelector<HTMLElement>("[data-call-card]")!;
    expect(card.style.getPropertyValue("--call-tint")).toBe("var(--identity-orange)");
    expect([...host.querySelectorAll("[data-call-line]")].map((line) => line.getAttribute("data-call-line"))).toEqual(["you", "bot"]);
    expect(host.querySelector('[data-call-line="you"]')!.parentElement!.className).toContain("justify-end");
    expect(host.querySelector('[data-call-line="you"]')!.textContent).toBe("You: Can you share the deck?");
    expect(button("Hang up").title).toBe("Hang up (Esc)");
    expect(button("Call settings")).toBeNull();
  });

  it("hides and shows the lines with the transcript button, keeping the words still being heard", () => {
    draw({ live: "and the" });
    flushSync(() => button("Transcript").click());
    expect(button("Transcript").getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelectorAll("[data-call-line]")).toHaveLength(1);
    expect(host.querySelector("[data-call-words]")!.textContent).toBe("and the");
    flushSync(() => button("Transcript").click());
    expect(host.querySelectorAll("[data-call-line]")).toHaveLength(3);
  });

  it("presses its own buttons", () => {
    const mute = vi.fn();
    const settings = vi.fn();
    draw({ mute: { label: "Mute", onClick: mute }, settings: { open: false, onClick: settings } });
    button("Mute").click();
    button("Call settings").click();
    expect(mute).toHaveBeenCalledTimes(1);
    expect(settings).toHaveBeenCalledTimes(1);
    draw({ ending: true });
    expect(button("Hang up").disabled).toBe(true);
  });
});

describe("callWaveMode", () => {
  it("is dots when quiet, bars from a measured voice, and moving bars for a voice it only knows is speaking", () => {
    expect(callWaveMode(0, false)).toBe("quiet");
    expect(callWaveMode(0.02, true)).toBe("quiet");
    expect(callWaveMode(0.3, false)).toBe("level");
    expect(callWaveMode(null, true)).toBe("speaking");
    expect(callWaveMode(null, false)).toBe("quiet");
  });
});
