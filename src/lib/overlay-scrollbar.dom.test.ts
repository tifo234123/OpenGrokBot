// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let frames: Array<(now: number) => void> = [];
let clock = 0;

function runFramesUntil(ms: number) {
  while (clock < ms) {
    clock += 16;
    const due = frames;
    frames = [];
    for (const frame of due) frame(clock);
  }
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  frames = [];
  clock = 0;
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => { frames = []; });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  document.documentElement.dataset.reducedMotion = "false";
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("overlay scrollbar", () => {
  it("fades in over 200ms on scroll, holds, and fades out over 200ms after 600ms of stillness", async () => {
    const { OVERLAY_SCROLLBAR, syncOverlayScrollbars } = await import("./overlay-scrollbar");
    expect(OVERLAY_SCROLLBAR).toEqual({ fadeInMs: 200, fadeOutMs: 200, lingerMs: 600 });
    syncOverlayScrollbars(true);
    const pane = document.createElement("div");
    document.body.append(pane);
    const thumb = () => Number(pane.style.getPropertyValue("--overlay-thumb") || 0);
    pane.dispatchEvent(new Event("scroll"));
    runFramesUntil(96);
    expect(thumb()).toBeGreaterThan(0.5);
    expect(thumb()).toBeLessThan(1);
    runFramesUntil(224);
    expect(thumb()).toBe(1);
    vi.advanceTimersByTime(599);
    runFramesUntil(400);
    expect(thumb()).toBe(1);
    clock = 1000;
    vi.advanceTimersByTime(1);
    runFramesUntil(1100);
    expect(thumb()).toBeGreaterThan(0);
    expect(thumb()).toBeLessThan(0.5);
    runFramesUntil(1240);
    expect(thumb()).toBe(0);
    syncOverlayScrollbars(false);
    pane.dispatchEvent(new Event("scroll"));
    runFramesUntil(1500);
    expect(thumb()).toBe(0);
  });

  it("shows and hides at once with reduced motion", async () => {
    document.documentElement.dataset.reducedMotion = "true";
    const { syncOverlayScrollbars } = await import("./overlay-scrollbar");
    syncOverlayScrollbars(true);
    const pane = document.createElement("div");
    document.body.append(pane);
    pane.dispatchEvent(new Event("scroll"));
    expect(pane.style.getPropertyValue("--overlay-thumb")).toBe("1.000");
    vi.advanceTimersByTime(600);
    expect(pane.style.getPropertyValue("--overlay-thumb")).toBe("");
    syncOverlayScrollbars(false);
  });
});
