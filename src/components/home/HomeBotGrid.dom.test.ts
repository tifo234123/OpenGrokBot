// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const openBotRow = vi.hoisted(() => vi.fn());
vi.mock("@/state/store", async (original) => ({ ...await original<typeof import("@/state/store")>(), openBotRow }));
vi.mock("@/lib/thread-preferences", () => ({ useShowThreads: () => false }));
vi.mock("../Sidebar", () => ({ useVisibleMessages: () => [] }));
vi.mock("../SidebarTiles", () => ({ renameBot: () => {} }));
vi.mock("../Avatar", () => ({ BotAvatar: () => null }));

import type { Bot } from "@/state/store";
import type { BotRowProps } from "../Sidebar";
import { HomeBotGrid, HomeBotTile } from "./HomeBotGrid";

let root: Root;
let container: HTMLElement;
let onMenu: ReturnType<typeof vi.fn>;

const tile = () => container.querySelector<HTMLElement>("[data-home-tile]")!;
const draw = (extra: Partial<BotRowProps> = {}) => act(async () => root.render(h(HomeBotTile, {
  bot: { id: "scout", threadId: "scout-thread", name: "Scout" } as Bot, selected: false, deleting: false, pendingQueued: {}, liveCall: null, dispatch: () => {}, onMenu, ...extra,
} as unknown as BotRowProps)));
const scout = (extra: Partial<Bot>) => ({ id: "scout", threadId: "scout-thread", name: "Scout", ...extra }) as Bot;
const marks = () => [...container.querySelectorAll("[data-home-mark]")].map((mark) => mark.getAttribute("data-home-mark"));
const pointer = (type: string, pointerType: string, x = 100, y = 200) =>
  act(async () => { tile().dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, clientX: x, clientY: y })); });
const wait = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
const key = (init: KeyboardEventInit) => act(async () => { tile().dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); });

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  onMenu = vi.fn();
  openBotRow.mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await draw();
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a Home tile's menu", () => {
  it.each(["touch", "pen"])("opens where a %s press is held, and the release does not open the chat", async (pointerType) => {
    await pointer("pointerdown", pointerType);
    await wait(499);
    expect(onMenu).not.toHaveBeenCalled();
    await wait(1);
    expect(onMenu).toHaveBeenCalledTimes(1);
    expect(onMenu).toHaveBeenCalledWith({ botId: "scout", x: 100, y: 200 });
    await pointer("pointerup", pointerType);
    await act(async () => tile().click());
    expect(openBotRow).not.toHaveBeenCalled();
  });

  it("stays shut when the finger moves away before the hold is up", async () => {
    await pointer("pointerdown", "touch");
    await pointer("pointermove", "touch", 100, 215);
    await wait(1000);
    expect(onMenu).not.toHaveBeenCalled();
  });

  it("keeps the hold through a tremor of a few pixels", async () => {
    await pointer("pointerdown", "touch");
    await pointer("pointermove", "touch", 104, 203);
    await wait(500);
    expect(onMenu).toHaveBeenCalledTimes(1);
  });

  it("stays shut when the browser takes the touch for a scroll", async () => {
    await pointer("pointerdown", "touch");
    await pointer("pointercancel", "touch");
    await wait(1000);
    expect(onMenu).not.toHaveBeenCalled();
  });

  it("leaves a tap to open the chat", async () => {
    await pointer("pointerdown", "touch");
    await wait(120);
    await pointer("pointerup", "touch");
    await act(async () => tile().click());
    await wait(1000);
    expect(onMenu).not.toHaveBeenCalled();
    expect(openBotRow).toHaveBeenCalledTimes(1);
  });

  it("does not open from a held mouse button", async () => {
    await pointer("pointerdown", "mouse");
    await wait(1000);
    expect(onMenu).not.toHaveBeenCalled();
  });

  it("opens by right-click, the ContextMenu key and Shift+F10", async () => {
    await act(async () => { tile().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 7, clientY: 9 })); });
    expect(onMenu).toHaveBeenLastCalledWith({ botId: "scout", x: 7, y: 9 });
    await key({ key: "ContextMenu" });
    await key({ key: "F10", shiftKey: true });
    expect(onMenu).toHaveBeenCalledTimes(3);
    await key({ key: "F10" });
    expect(onMenu).toHaveBeenCalledTimes(3);
  });
});

describe("a Home tile", () => {
  it("opens the chat from Enter and Space, through Home's navigation", async () => {
    const navigate = vi.fn((open: () => void) => open());
    await act(async () => root.render(h(HomeBotTile, { bot: scout({}), pendingQueued: {}, liveCall: null, dispatch: () => {}, onMenu, navigate } as never)));
    await key({ key: "Enter" });
    await wait(120);
    await key({ key: " " });
    await wait(120);
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(openBotRow).toHaveBeenCalledTimes(2);
  });

  it("stays dimmed for 120 ms before the chat opens, and opens it once however often it is pressed meanwhile", async () => {
    await act(async () => tile().click());
    await act(async () => tile().click());
    await wait(119);
    expect(tile().hasAttribute("data-home-pressed")).toBe(true);
    expect(openBotRow).not.toHaveBeenCalled();
    await wait(1);
    expect(tile().hasAttribute("data-home-pressed")).toBe(false);
    expect(openBotRow).toHaveBeenCalledTimes(1);
  });

  it("opens the chat at once with reduced motion", async () => {
    document.documentElement.dataset.reducedMotion = "true";
    await act(async () => tile().click());
    expect(openBotRow).toHaveBeenCalledTimes(1);
    expect(tile().hasAttribute("data-home-pressed")).toBe(false);
    delete document.documentElement.dataset.reducedMotion;
  });

  it("is not a sidebar row, so what looks a bot's row up by that name finds the sidebar's", () => {
    expect(tile().hasAttribute("data-sidebar-bot-row")).toBe(false);
  });

  it.each([
    [{ activity: "waiting-on-you" }, "waiting", "Scout · Waiting for you…"],
    [{ busy: true }, "working", "Scout · Working"],
    [{ waitingForTeammates: true }, "teammate-wait", "Scout · Waiting on a teammate…"],
    [{ unread: true }, "unread", "Scout · Unread"],
  ] as Array<[Partial<Bot>, string, string]>)("marks a bot that is %o as %s", async (state, mark, label) => {
    await draw({ bot: scout(state) });
    expect(marks()).toEqual([mark]);
    expect(tile().getAttribute("aria-label")).toBe(label);
  });

  it("has no mark while nothing is going on", () => {
    expect(marks()).toEqual([]);
    expect(tile().getAttribute("aria-label")).toBe("Scout");
  });

  it("shows the Live call badge in place of any other mark", async () => {
    await draw({ bot: scout({ unread: true }), liveCall: { status: "active", botId: "scout" } as unknown as BotRowProps["liveCall"] });
    expect(marks()).toEqual(["live-call"]);
    expect(tile().getAttribute("aria-label")).toBe("Scout · On a Live call · Unread");
  });

  it("turns its name into a field when a rename is asked for", async () => {
    expect(container.querySelector("input")).toBeNull();
    await draw({ renameRequest: 1 });
    expect(container.querySelector("input")?.value).toBe("Scout");
    await act(async () => container.querySelector("input")!.click());
    expect(openBotRow).not.toHaveBeenCalled();
  });
});

describe("the Home grid", () => {
  const names = ["ada", "bo", "cy"];
  const tiles = () => [...container.querySelectorAll<HTMLElement>("[data-home-tile]")];
  const stops = () => tiles().filter((one) => one.tabIndex === 0).map((one) => one.dataset.homeTile);
  const focused = () => (document.activeElement as HTMLElement | null)?.dataset.homeTile;
  const press = (name: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: name })); });
  const drawGrid = (ids = names) => act(async () => root.render(h(HomeBotGrid, {
    bots: ids.map((id) => ({ id, threadId: `${id}-thread`, name: id }) as Bot), chiefId: null,
    row: (bot: Bot) => ({ bot, selected: false, deleting: false, pendingQueued: {}, liveCall: null, dispatch: () => {}, onMenu }) as unknown as BotRowProps,
  })));

  it("is one tab stop, which the arrows, Home and End move from bot to bot", async () => {
    await drawGrid();
    expect(stops()).toEqual(["ada"]);
    await act(async () => tiles()[0]!.focus());
    await press("ArrowRight");
    expect(focused()).toBe("bo");
    expect(stops()).toEqual(["bo"]);
    await press("End");
    expect(focused()).toBe("cy");
    await press("ArrowRight");
    expect(focused()).toBe("cy");
    await press("ArrowLeft");
    expect(focused()).toBe("bo");
    await press("Home");
    expect(focused()).toBe("ada");
    expect(stops()).toEqual(["ada"]);
  });

  it("gives the tab stop back to the first bot when the one that had it is gone", async () => {
    await drawGrid();
    await act(async () => tiles()[2]!.focus());
    expect(stops()).toEqual(["cy"]);
    await drawGrid(["ada", "bo"]);
    expect(stops()).toEqual(["ada"]);
  });

  it("marks the bots scrolled out of view, whose idle blink the stylesheet then stops", async () => {
    let report: IntersectionObserverCallback = () => {};
    const watched: Element[] = [];
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: IntersectionObserverCallback) { report = callback; }
      observe(target: Element) { watched.push(target); }
      disconnect() {}
    });
    await drawGrid();
    expect(watched).toEqual(tiles());
    const seen = (target: Element, isIntersecting: boolean) => report([{ target, isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
    seen(tiles()[2]!, false);
    expect(tiles().map((one) => one.hasAttribute("data-home-offscreen"))).toEqual([false, false, true]);
    seen(tiles()[2]!, true);
    expect(tiles().map((one) => one.hasAttribute("data-home-offscreen"))).toEqual([false, false, false]);
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "styles", "home.css"), "utf8");
    expect(css).toMatch(/\[data-home-tile\]:not\(\[data-home-offscreen\]\) \[data-home-avatar\] \.gloss-eyes[^{]*\{[^}]*animation: gloss-blink/);
  });
});
