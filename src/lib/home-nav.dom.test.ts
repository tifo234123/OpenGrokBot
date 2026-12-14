// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { HOME_NAV_ATTRIBUTE, homeNavTransition, setHomeOpen } from "@/lib/home-nav";

afterEach(() => {
  setHomeOpen(false);
  localStorage.clear();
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

describe("setHomeOpen", () => {
  const directions = () => {
    const seen: Array<string | null> = [];
    Object.defineProperty(document, "startViewTransition", { configurable: true, value: (update: () => void) => {
      seen.push(document.documentElement.getAttribute(HOME_NAV_ATTRIBUTE));
      update();
      return { ready: Promise.resolve(), finished: Promise.resolve(), updateCallbackDone: Promise.resolve(), skipTransition: () => {} };
    } });
    return seen;
  };

  it("pops Home in from a chat and pushes the chat picked there over it", () => {
    const seen = directions();
    const opened = vi.fn();
    setHomeOpen(true, { toChat: true });
    setHomeOpen(false, { also: opened, toChat: true });
    expect(seen).toEqual(["pop", "push"]);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("opens and leaves at once when the other side is not a chat", () => {
    const seen = directions();
    const opened = vi.fn();
    setHomeOpen(true);
    setHomeOpen(false, { also: opened });
    expect(seen).toEqual([]);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("omb-home-open")).toBe("0");
  });

  it("runs no transition when Home is already as asked", () => {
    const seen = directions();
    const again = vi.fn();
    setHomeOpen(false, { also: again, toChat: true });
    expect(seen).toEqual([]);
    expect(again).toHaveBeenCalledTimes(1);
  });
});
