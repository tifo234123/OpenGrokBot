import { describe, expect, it } from "vitest";
import { applyPointerFrame, pointerTone, sayHoldMs, type PcPointers } from "./pc-screen";

const none: PcPointers = { you: null, bot: null };
const frame = { kind: "pointer" as const, botId: "b", threadId: "t" };

describe("applyPointerFrame", () => {
  it("reads an old frame with no words or marks as the plain pointer", () => {
    expect(applyPointerFrame(none, { ...frame, who: "bot", x: 0.5, y: 0.25, at: 10 }, 99)).toEqual({ you: null, bot: { who: "bot", x: 0.5, y: 0.25, at: 10 } });
  });

  it("carries the bot's click, words and speaking, and adds its marks to those shown", () => {
    const first = applyPointerFrame(none, {
      ...frame, who: "bot", x: 0.5, y: 0.25, at: 10, click: true, say: "Here.", speaking: true,
      marks: [{ kind: "box", x: 0.1, y: 0.2, width: 0.3, height: 0.1 }],
    }, 99);
    expect(first).toEqual({
      you: null,
      bot: { who: "bot", x: 0.5, y: 0.25, at: 10, click: true, say: "Here.", speaking: true },
      marks: [{ id: "10-0", mark: { kind: "box", x: 0.1, y: 0.2, width: 0.3, height: 0.1 }, at: 99 }],
    });
    const second = applyPointerFrame(first, { ...frame, who: "bot", x: 0.6, y: 0.3, at: 20, marks: [{ kind: "arrow", x: 0, y: 0, toX: 0.5, toY: 0.5 }] }, 120);
    expect(second.marks?.map((one) => one.id)).toEqual(["10-0", "20-0"]);
    expect(second.bot).toEqual({ who: "bot", x: 0.6, y: 0.3, at: 20 });
  });

  it("never lets the person's pointer carry the bot's fields", () => {
    const next = applyPointerFrame(none, { ...frame, who: "you", x: 0.1, y: 0.1, at: 5, say: "x", click: true, marks: [{ kind: "box", x: 0, y: 0, width: 1, height: 1 }] }, 6);
    expect(next).toEqual({ you: { who: "you", x: 0.1, y: 0.1, at: 5 }, bot: null });
  });

  it("keeps the newest twelve marks", () => {
    let now = none;
    for (let at = 1; at <= 14; at += 1) now = applyPointerFrame(now, { ...frame, who: "bot", x: 0, y: 0, at, marks: [{ kind: "box", x: 0, y: 0, width: 1, height: 1 }] }, at);
    expect(now.marks?.map((one) => one.id)).toEqual(["3-0", "4-0", "5-0", "6-0", "7-0", "8-0", "9-0", "10-0", "11-0", "12-0", "13-0", "14-0"]);
  });
});

describe("sayHoldMs", () => {
  it.each([["Short.", 4000], ["x".repeat(60), 4000], ["x".repeat(120), 7600], ["x".repeat(200), 10_000]] as const)("holds %s for %ims", (text, ms) => {
    expect(sayHoldMs(text)).toBe(ms);
  });
});

describe("pointerTone", () => {
  it("draws a mono mascot and an unknown colour graphite with white ink", () => {
    expect(pointerTone({ color: "orange", mascotBodyColor: "ink" })).toEqual({ fill: "#2b2b30", ink: "#ffffff" });
    expect(pointerTone({ color: "nope" as never })).toEqual({ fill: "#2b2b30", ink: "#ffffff" });
  });
  it("gives two colours two fills", () => {
    expect(pointerTone({ color: "orange" }).fill).not.toBe(pointerTone({ color: "green" }).fill);
  });
});
