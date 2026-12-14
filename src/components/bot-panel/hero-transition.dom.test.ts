// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { withBotHero } from "./hero-transition";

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

describe("withBotHero", () => {
  it("opens plainly, with no transition and nothing set on the page, while the header has no hero hooks", () => {
    document.body.innerHTML = '<div data-chathead-pill-slot><span>Scout</span></div>';
    const update = vi.fn();
    withBotHero(update);
    expect(update).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });

  it("names the header's parts first and the panel's in the update, then clears the mark when it finishes", async () => {
    document.body.innerHTML = header;
    const update = vi.fn(() => { document.body.insertAdjacentHTML("beforeend", panel); });
    withBotHero(update);
    expect(document.documentElement.dataset.botHero).toBe("header");
    await flush();
    expect(update).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.botHero).toBe("panel");
    expect(started[0]!.skip).not.toHaveBeenCalled();
    started[0]!.finish();
    await flush();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });

  it("plays back from the panel on close", async () => {
    document.body.innerHTML = header + panel;
    withBotHero(() => document.getElementById("bot-panel")!.remove());
    expect(document.documentElement.dataset.botHero).toBe("panel");
    await flush();
    expect(document.documentElement.dataset.botHero).toBe("header");
    expect(started[0]!.skip).not.toHaveBeenCalled();
  });

  it("skips its own transition when the side it lands on has no hooks", async () => {
    document.body.innerHTML = header;
    const update = vi.fn();
    withBotHero(update);
    await flush();
    expect(update).toHaveBeenCalledOnce();
    expect(started[0]!.skip).toHaveBeenCalledOnce();
  });

  it("leaves a transition already running alone and updates at once", () => {
    document.body.innerHTML = header;
    const other = { skipTransition: vi.fn() };
    (document as { activeViewTransition?: unknown }).activeViewTransition = other;
    const update = vi.fn();
    withBotHero(update);
    expect(update).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(other.skipTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });

  it("does not start a second hero while one runs", async () => {
    document.body.innerHTML = header;
    withBotHero(() => document.body.insertAdjacentHTML("beforeend", panel));
    const second = vi.fn();
    withBotHero(second);
    expect(second).toHaveBeenCalledOnce();
    expect(document.startViewTransition).toHaveBeenCalledOnce();
  });

  it("updates without a transition under reduced motion and leaves no mark", () => {
    document.documentElement.dataset.reducedMotion = "true";
    document.body.innerHTML = header;
    const update = vi.fn();
    withBotHero(update);
    expect(update).toHaveBeenCalledOnce();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.botHero).toBeUndefined();
  });
});
