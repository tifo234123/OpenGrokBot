import { describe, expect, it } from "vitest";

import { wearMaterial } from "./window-material.mjs";

function fakeWindow() {
  const calls = [];
  return {
    calls,
    setBackgroundMaterial: (material) => calls.push(["material", material]),
    setVibrancy: (type, options) => calls.push(["vibrancy", type, options]),
  };
}

describe("wearMaterial", () => {
  it("lays acrylic on Windows 11 22H2 and later, and takes it away again", () => {
    const win = fakeWindow();
    expect(wearMaterial(win, "acrylic", "win32", "10.0.22631")).toBe(true);
    expect(wearMaterial(win, null, "win32", "10.0.22631")).toBe(false);
    expect(win.calls).toEqual([["material", "acrylic"], ["material", "none"]]);
  });

  it("refuses acrylic on an older Windows, which cannot draw it, and leaves the window alone", () => {
    const win = fakeWindow();
    expect(wearMaterial(win, "acrylic", "win32", "10.0.19045")).toBe(false);
    expect(win.calls).toEqual([]);
  });

  it("sets and clears the vibrancy view on macOS without animating", () => {
    const win = fakeWindow();
    expect(wearMaterial(win, "under-window", "darwin", "24.0.0")).toBe(true);
    expect(wearMaterial(win, null, "darwin", "24.0.0")).toBe(false);
    expect(win.calls).toEqual([["vibrancy", "under-window", { animationDuration: 0 }], ["vibrancy", null, { animationDuration: 0 }]]);
  });

  it("says no glass when the window throws or the platform has no material", () => {
    const throwing = { setBackgroundMaterial: () => { throw new Error("not supported"); } };
    expect(wearMaterial(throwing, "acrylic", "win32", "10.0.22631")).toBe(false);
    expect(wearMaterial(fakeWindow(), "acrylic", "linux", "6.8.0")).toBe(false);
  });
});
