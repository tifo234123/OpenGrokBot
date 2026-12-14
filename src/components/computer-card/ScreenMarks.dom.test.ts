// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PcShownMark } from "@/lib/pc-screen";
import { markPath, markPhase, ScreenMarks } from "./ScreenMarks";

let container: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(100_000);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const pass = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
const phases = () => [...container.querySelectorAll<SVGPathElement>(".pc-mark")].map((path) => `${path.dataset.pcMark}:${path.dataset.markPhase}`);

describe("markPath", () => {
  it("draws each kind in the thousand-unit stage", () => {
    expect(markPath({ kind: "underline", x: 0.1, y: 0.5, toX: 0.3, toY: 0.5 })).toBe("M100 500 Q200 492 300 500");
    expect(markPath({ kind: "arrow", x: 0.1, y: 0.1, toX: 0.4, toY: 0.1 })).toBe("M100 100 L400 100 L378 113.2 L400 100 L378 86.8");
    expect(markPath({ kind: "box", x: 0.2, y: 0.2, width: 0.5, height: 0.2 })).toBe(
      "M182 188 H718 Q730 188 730 200 V400 Q730 412 718 412 H182 Q170 412 170 400 V200 Q170 188 182 188 Z");
    expect(markPath({ kind: "circle", x: 0.4, y: 0.4, width: 0.2, height: 0.1 })).toMatch(/^M\d/);
  });

  it("closes a ring past where it began, as a hand would", () => {
    const d = markPath({ kind: "circle", x: 0.4, y: 0.4, width: 0.2, height: 0.1 });
    expect(d.split(/[MCS]/).filter(Boolean)).toHaveLength(5);
    expect(d.startsWith("M414.9 407.5 C")).toBe(true);
  });
});

describe("markPhase", () => {
  it.each([[0, "draw"], [299, "draw"], [300, "hold"], [3299, "hold"], [3300, "fade"], [3699, "fade"], [3700, null]] as const)("at %ims is %s", (ms, phase) => {
    expect(markPhase(ms)).toBe(phase);
  });
});

describe("the marks", () => {
  it("draws each mark in, holds it three seconds, fades it, then removes it", async () => {
    const circle: PcShownMark = { id: "a", mark: { kind: "circle", x: 0.4, y: 0.4, width: 0.2, height: 0.1 }, at: 100_000 };
    const underline: PcShownMark = { id: "b", mark: { kind: "underline", x: 0.1, y: 0.8, toX: 0.4, toY: 0.8 }, at: 101_000 };
    const draw = (marks: PcShownMark[]) => act(async () => root.render(createElement(ScreenMarks, { marks, color: "#e78531" })));
    await draw([circle]);
    expect(container.querySelector<SVGElement>(".pc-marks")?.style.getPropertyValue("--pc-mark")).toBe("#e78531");
    expect(phases()).toEqual(["circle:draw"]);
    await pass(300);
    expect(phases()).toEqual(["circle:hold"]);
    await pass(700);
    await draw([circle, underline]);
    expect(phases()).toEqual(["circle:hold", "underline:draw"]);
    await pass(2300);
    expect(phases()).toEqual(["circle:fade", "underline:hold"]);
    await pass(400);
    expect(phases()).toEqual(["underline:hold"]);
    await pass(3000);
    expect(phases()).toEqual([]);
    expect(container.querySelector(".pc-marks")).toBeNull();
  });
});
