// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { closeBotPanelWithHero, openBotPanelWithHero } from "./hero-transition";

const header = '<div data-chathead-pill-slot><span data-bot-hero-mascot></span><span data-bot-hero-name>Scout</span></div>';
const panel = '<div id="bot-panel"><button data-panel-avatar></button><div data-panel-name-row><h2>Scout</h2></div></div>';

type Started = { callback: () => void; skip: ReturnType<typeof vi.fn>; finish: () => void };
let started: Started[];

beforeEach(() => {
  started = [];
  delete document.documentElement.dataset.reducedMotion;
  document.startViewTransition = vi.fn((callback: () => void) => {
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    const skip = vi.fn();
    const updateCallbackDone = Promise.resolve().then(callback);
    started.push({ callback, skip, finish });
    return { updateCallbackDone, ready: Promise.resolve(), finished, skipTransition: skip } as unknown as ViewTransition;
  }) as unknown as typeof document.startViewTransition;
});
afterEach(async () => {
  for (const transition of started) transition.finish();
  for (let i = 0; i < 4; i++) await Promise.resolve();
  document.body.innerHTML = "";
  delete document.documentElement.dataset.botHero;
  delete (document as { activeViewTransition?: unknown }).activeViewTransition;
});

const flush = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

describe("openBotPanelWithHero", () => {
  it("opens plainly, with no transition and nothing set on the page, while the header has no hero hooks", () => {
    document.body.innerHTML = '<div data-chathead-pill-slot><span>Scout</span></div>';
    const open = vi.fn();
    openBotPanelWithHero(open);
    expect(open).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });

  it("opens plainly when the header names its mascot some other way", () => {
    document.body.innerHTML = '<div data-chathead-pill-slot><span data-bot-hero-avatar></span><span data-bot-hero-name>Scout</span></div>';
    const open = vi.fn();
    openBotPanelWithHero(open);
    expect(open).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
  });

  it("names the header's parts first and the panel's in the update, then clears the mark when it finishes", async () => {
    document.body.innerHTML = header;
    const open = vi.fn(() => { document.body.insertAdjacentHTML("beforeend", panel); });
    openBotPanelWithHero(open);
    expect(document.documentElement.dataset.botHero).toBe("header");
    await flush();
    expect(open).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.botHero).toBe("panel");
    expect(started[0]!.skip).not.toHaveBeenCalled();
    started[0]!.finish();
    await flush();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });

  it("skips its own transition when the panel it opened has no hooks", async () => {
    document.body.innerHTML = header;
    const open = vi.fn();
    openBotPanelWithHero(open);
    await flush();
    expect(open).toHaveBeenCalledOnce();
    expect(started[0]!.skip).toHaveBeenCalledOnce();
  });

  it("opens plainly while the panel is already there", () => {
    document.body.innerHTML = header + panel;
    const open = vi.fn();
    openBotPanelWithHero(open);
    expect(open).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });

  it("leaves a transition already running alone and opens at once", () => {
    document.body.innerHTML = header;
    const other = { skipTransition: vi.fn() };
    (document as { activeViewTransition?: unknown }).activeViewTransition = other;
    const open = vi.fn();
    openBotPanelWithHero(open);
    expect(open).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(other.skipTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });

  it("does not start a second hero while one runs", async () => {
    document.body.innerHTML = header;
    openBotPanelWithHero(() => document.body.insertAdjacentHTML("beforeend", panel));
    const close = vi.fn();
    closeBotPanelWithHero(close);
    expect(close).toHaveBeenCalledOnce();
    expect(document.startViewTransition).toHaveBeenCalledOnce();
  });

  it("opens without a transition under reduced motion and leaves no mark", () => {
    document.documentElement.dataset.reducedMotion = "true";
    document.body.innerHTML = header;
    const open = vi.fn();
    openBotPanelWithHero(open);
    expect(open).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });
});

describe("closeBotPanelWithHero", () => {
  it("plays back from the panel to the header", async () => {
    document.body.innerHTML = header + panel;
    closeBotPanelWithHero(() => document.getElementById("bot-panel")!.remove());
    expect(document.documentElement.dataset.botHero).toBe("panel");
    await flush();
    expect(document.documentElement.dataset.botHero).toBe("header");
    expect(started[0]!.skip).not.toHaveBeenCalled();
  });

  it("closes plainly from a page of the panel, where the avatar and the name are not shown", () => {
    document.body.innerHTML = `${header}<div id="bot-panel"></div>`;
    const close = vi.fn();
    closeBotPanelWithHero(close);
    expect(close).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
  });
});
