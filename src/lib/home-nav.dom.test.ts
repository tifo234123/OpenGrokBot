// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HOME_NAV_ATTRIBUTE, homeAllowed, homeNavTransition, setHomeOpen, useHomeOpen, useHomeShown, type HomeGate } from "@/lib/home-nav";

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

  it("cross-fades between a chat and Home, never the phone's push or pop that would slide the window's frame", () => {
    const seen = directions();
    const opened = vi.fn();
    setHomeOpen(true, { toChat: true });
    setHomeOpen(false, { also: opened, toChat: true });
    expect(seen).toEqual(["fade", "fade"]);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("opens and leaves at once when the other side is not a chat", () => {
    const seen = directions();
    const opened = vi.fn();
    setHomeOpen(true);
    setHomeOpen(false, { also: opened });
    expect(seen).toEqual([]);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("runs no transition when Home is already as asked", () => {
    const seen = directions();
    const again = vi.fn();
    setHomeOpen(false, { also: again, toChat: true });
    expect(seen).toEqual([]);
    expect(again).toHaveBeenCalledTimes(1);
  });
});

describe("Home after a reload", () => {
  it("starts closed whatever an earlier session stored, and stores nothing itself", async () => {
    localStorage.setItem("omb-home-open", "1");
    vi.resetModules();
    const fresh = await import("@/lib/home-nav");
    let open: boolean | null = null;
    const Probe = () => { open = fresh.useHomeOpen(); return null; };
    const container = document.createElement("div");
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const root = createRoot(container);
    await act(async () => root.render(h(Probe)));
    expect(open).toBe(false);
    await act(async () => fresh.setHomeOpen(true));
    expect(open).toBe(true);
    expect(localStorage.getItem("omb-home-open")).toBe("1");
    localStorage.clear();
    await act(async () => fresh.setHomeOpen(false));
    expect(localStorage.length).toBe(0);
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});

describe("where Home may show", () => {
  const simpleDesk: HomeGate = { advanced: false, sidebarInline: true, calendarFocus: false };

  it("is Simple mode, at widths where the bot list sits beside the chat, outside the calendar", () => {
    expect(homeAllowed(simpleDesk)).toBe(true);
    expect(homeAllowed({ ...simpleDesk, advanced: true })).toBe(false);
    expect(homeAllowed({ ...simpleDesk, sidebarInline: false })).toBe(false);
    expect(homeAllowed({ ...simpleDesk, calendarFocus: true })).toBe(false);
  });

  it.each([{ advanced: true }, { sidebarInline: false }, { calendarFocus: true }] as Array<Partial<HomeGate>>)(
    "closes an open Home for good once %o, so it is not there on the way back",
    async (change) => {
      vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
      let shown: boolean | null = null, open: boolean | null = null;
      const Probe = ({ gate }: { gate: HomeGate }) => { shown = useHomeShown(gate); open = useHomeOpen(); return null; };
      const root = createRoot(document.createElement("div"));
      await act(async () => root.render(h(Probe, { gate: simpleDesk })));
      await act(async () => setHomeOpen(true));
      expect(shown).toBe(true);
      await act(async () => root.render(h(Probe, { gate: { ...simpleDesk, ...change } })));
      expect(shown).toBe(false);
      expect(open).toBe(false);
      await act(async () => root.render(h(Probe, { gate: simpleDesk })));
      expect(shown).toBe(false);
      await act(async () => root.unmount());
      vi.unstubAllGlobals();
    },
  );
});
