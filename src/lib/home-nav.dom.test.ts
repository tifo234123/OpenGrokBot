// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { HOME_NAV_ATTRIBUTE, homeNavTransition } from "@/lib/home-nav";

afterEach(() => {
  delete (document as { startViewTransition?: unknown }).startViewTransition;
  document.documentElement.removeAttribute(HOME_NAV_ATTRIBUTE);
  delete document.documentElement.dataset.reducedMotion;
  vi.restoreAllMocks();
});

function fakeTransitions() {
  let finish = () => {};
  const finished = new Promise<void>((resolve) => { finish = resolve; });
  const start = vi.fn((update: () => void) => {
    update();
    return { ready: Promise.resolve(), finished, updateCallbackDone: Promise.resolve(), skipTransition: () => {} };
  });
  Object.defineProperty(document, "startViewTransition", { configurable: true, value: start });
  return { start, finish };
}

describe("homeNavTransition", () => {
  it("marks the document with the direction while the transition runs and clears it after", async () => {
    const { start, finish } = fakeTransitions();
    const update = vi.fn(() => expect(document.documentElement.getAttribute(HOME_NAV_ATTRIBUTE)).toBe("push"));
    homeNavTransition("push", update);
    expect(start).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    finish();
    await vi.waitFor(() => expect(document.documentElement.hasAttribute(HOME_NAV_ATTRIBUTE)).toBe(false));
  });

  it("updates at once with no transition under reduced motion", () => {
    const { start } = fakeTransitions();
    document.documentElement.dataset.reducedMotion = "true";
    const update = vi.fn();
    homeNavTransition("pop", update);
    expect(update).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    expect(document.documentElement.hasAttribute(HOME_NAV_ATTRIBUTE)).toBe(false);
  });

  it("updates at once where the browser has no view transitions", () => {
    const update = vi.fn();
    homeNavTransition("pop", update);
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.documentElement.hasAttribute(HOME_NAV_ATTRIBUTE)).toBe(false);
  });
});
