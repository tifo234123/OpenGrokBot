// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const openBotRow = vi.hoisted(() => vi.fn());
vi.mock("@/state/store", () => ({ openBotRow }));
vi.mock("@/lib/thread-preferences", () => ({ useShowThreads: () => false }));
vi.mock("../Sidebar", () => ({ useVisibleMessages: () => [] }));
vi.mock("../SidebarTiles", () => ({ renameBot: () => {} }));
vi.mock("../SidebarBotActivity", () => ({ sidebarBotStatus: () => ({ waiting: false, working: false, failed: false, queued: false }) }));
vi.mock("../unread-notice", () => ({ useBotUnread: () => ({ unread: false, noticing: false }) }));
vi.mock("../Avatar", () => ({ BotAvatar: () => null }));

import type { Bot } from "@/state/store";
import type { BotRowProps } from "../Sidebar";
import { HomeBotTile } from "./HomeBotGrid";

let root: Root;
let container: HTMLElement;
let onMenu: ReturnType<typeof vi.fn>;

const tile = () => container.querySelector<HTMLElement>("[data-home-tile]")!;
const draw = (extra: Partial<BotRowProps> = {}) => act(async () => root.render(h(HomeBotTile, {
  bot: { id: "scout", name: "Scout" } as Bot, selected: false, deleting: false, pendingQueued: [], dispatch: () => {}, onMenu, ...extra,
} as unknown as BotRowProps)));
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
    await act(async () => root.render(h(HomeBotTile, { bot: { id: "scout", name: "Scout" } as Bot, pendingQueued: [], dispatch: () => {}, onMenu, navigate } as never)));
    await key({ key: "Enter" });
    await key({ key: " " });
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(openBotRow).toHaveBeenCalledTimes(2);
  });

  it("turns its name into a field when a rename is asked for", async () => {
    expect(container.querySelector("input")).toBeNull();
    await draw({ renameRequest: 1 });
    expect(container.querySelector("input")?.value).toBe("Scout");
    await act(async () => container.querySelector("input")!.click());
    expect(openBotRow).not.toHaveBeenCalled();
  });
});
