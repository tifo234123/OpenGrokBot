// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PcPointer } from "@/lib/pc-screen";
import { BotPointer } from "./BotPointer";

let container: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const look = { name: "Pepper", color: "orange" as const };
const point = (fields: Partial<PcPointer> = {}): PcPointer => ({ who: "bot", x: 0.4, y: 0.5, at: 1000, ...fields });
const show = (pointer: PcPointer, compact = false) => act(async () => root.render(createElement(BotPointer, { look, pointer, compact })));
const tag = () => container.querySelector<HTMLElement>(".pc-tag")!;
const pass = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });

describe("the bot's pointer", () => {
  it("carries the bot's mascot and name in a pill of its colour", async () => {
    await show(point());
    const pointer = container.querySelector<HTMLElement>('[data-pc-pointer="bot"]')!;
    expect(pointer.style.getPropertyValue("--pc-bot")).toMatch(/^#[0-9a-f]{6}$/i);
    expect(pointer.style.getPropertyValue("--pc-bot-ink")).toBe("#ffffff");
    expect(container.querySelector(".pc-tag-name")?.textContent).toBe("Pepper");
    expect(container.querySelector(".pc-tag-mascot svg, .pc-tag-mascot img")).not.toBeNull();
    expect(tag().dataset.said).toBeUndefined();
    expect(container.querySelector(".pc-say")).toBeNull();
  });

  it("keeps a thumbnail's pointer to the arrow and mascot, with no words", async () => {
    await show(point({ say: "Here is the code field." }), true);
    expect(container.querySelector(".pc-tag-name")).toBeNull();
    expect(container.querySelector(".pc-say")).toBeNull();
    expect(tag().dataset.said).toBeUndefined();
  });

  it("grows into a bubble with its words for four seconds, then shrinks back keeping them for the shrink", async () => {
    await show(point({ say: "I'll click Verify." }));
    expect(tag().dataset.said).toBe("open");
    expect(container.querySelector(".pc-say-text")?.textContent).toBe("I'll click Verify.");
    await pass(3990);
    expect(tag().dataset.said).toBe("open");
    await pass(20);
    expect(tag().dataset.said).toBeUndefined();
    expect(container.querySelector(".pc-say-text")?.textContent).toBe("I'll click Verify.");
  });

  it("holds longer words longer", async () => {
    await show(point({ say: "x".repeat(110) }));
    await pass(6990);
    expect(tag().dataset.said).toBe("open");
    await pass(20);
    expect(tag().dataset.said).toBeUndefined();
  });

  it("stays open with sound bars while speaking, and closes four seconds after", async () => {
    await show(point({ say: "Type the code from your phone.", speaking: true }));
    expect(container.querySelectorAll("[data-pc-speaking] > i")).toHaveLength(4);
    await pass(20_000);
    expect(tag().dataset.said).toBe("open");
    await show(point({ at: 2000, speaking: false }));
    expect(container.querySelector("[data-pc-speaking]")).toBeNull();
    await pass(3990);
    expect(tag().dataset.said).toBe("open");
    await pass(20);
    expect(tag().dataset.said).toBeUndefined();
  });

  it("keeps the words open across a later step that says nothing", async () => {
    await show(point({ say: "Opening settings." }));
    await pass(2000);
    await show(point({ at: 3000, x: 0.6 }));
    expect(tag().dataset.said).toBe("open");
    await pass(2010);
    expect(tag().dataset.said).toBeUndefined();
  });

  it("ripples once a click lands, after the glide", async () => {
    await show(point());
    expect(container.querySelector("[data-pc-ripple]")).toBeNull();
    await show(point({ at: 1300, x: 0.7, click: true }));
    expect(container.querySelector<HTMLElement>("[data-pc-ripple]")?.style.animationDelay).toBe("300ms");
    await show(point({ at: 1600, x: 0.2 }));
    expect(container.querySelector("[data-pc-ripple]")).toBeNull();
  });

  it("puts the tag on the arrow's other side near the picture's right and bottom edges", async () => {
    await show(point({ x: 0.9, y: 0.9 }));
    const pointer = container.querySelector<HTMLElement>('[data-pc-pointer="bot"]')!;
    expect(pointer.hasAttribute("data-flip-x")).toBe(true);
    expect(pointer.hasAttribute("data-flip-y")).toBe(true);
    await show(point({ x: 0.6, y: 0.5 }));
    expect(pointer.hasAttribute("data-flip-x")).toBe(false);
    expect(pointer.hasAttribute("data-flip-x-narrow")).toBe(true);
  });
});
