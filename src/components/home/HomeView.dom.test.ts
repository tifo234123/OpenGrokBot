// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ state: {} as AppState, dispatch: vi.fn() }));
vi.mock("@/state/store", async (original) => ({
  ...await original<typeof import("@/state/store")>(),
  useStore: () => ({ state: fixture.state, dispatch: fixture.dispatch }),
}));
vi.mock("@/state/store-select", async (original) => (await import("@/testing/plain-store-select")).plainStoreSelect(await original()));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => true }));
vi.mock("@/lib/default-bot", async (original) => ({ ...await original<typeof import("@/lib/default-bot")>(), useViewerEmail: () => null, useWelcomingBot: () => null }));
vi.mock("@/lib/thread-preferences", () => ({ useShowThreads: () => false }));
vi.mock("../lazy-views", () => ({ SearchResults: () => null }));
vi.mock("../Sidebar", () => ({
  useVisibleMessages: () => [],
  botRowProps: (_state: unknown, dispatch: unknown, bot: Bot, layout: object) => ({ ...layout, bot, selected: false, deleting: false, pendingQueued: {}, liveCall: null, dispatch }),
}));
vi.mock("../SidebarTiles", () => ({ renameBot: () => {} }));
vi.mock("../SidebarPhoneBar", () => ({ SidebarPhoneBar: () => null }));
vi.mock("../SidebarProfileMenu", () => ({ SidebarProfileMenu: () => null }));
vi.mock("../Avatar", () => ({ BotAvatar: () => null, MausAvatar: () => null }));

import { registerHomeBotMenu, setHomeOpen, useHomeOpen } from "@/lib/home-nav";
import { initialState } from "@/state/store";
import { ConfirmDialog } from "../ConfirmDialog";
import { HomeButton, HomeView } from "./HomeView";

const bot = (id: string, extra: Partial<Bot> = {}) => ({ id, threadId: `${id}-thread`, name: id, messages: [], ...extra }) as Bot;

function Window() {
  const open = useHomeOpen();
  return h("div", { id: "content" },
    h("aside", { id: "sidebar" }, h(HomeButton, { className: "" })),
    h("main", { id: "chat" }, h("button", { type: "button" }, "Send"), h("div", { role: "dialog", id: "panel-under-home" })),
    open && h(HomeView));
}

let root: Root;
let container: HTMLElement;
const home = () => document.querySelector<HTMLElement>("[data-home-view]");
const open = () => act(async () => setHomeOpen(true));
const escape = () => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.state = { ...initialState, hydrated: true, activeView: "files", bots: [bot("scout"), bot("chief", { chiefOfStaff: true })] };
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(h(Window)));
});
afterEach(async () => {
  await act(async () => setHomeOpen(false));
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("Home over the window", () => {
  it("takes focus on its first bot, and makes what it covers inert until it closes", async () => {
    await open();
    expect((document.activeElement as HTMLElement).dataset.homeTile).toBe("chief");
    expect(document.getElementById("sidebar")!.hasAttribute("inert")).toBe(true);
    expect(document.getElementById("chat")!.hasAttribute("inert")).toBe(true);
    expect(home()!.hasAttribute("inert")).toBe(false);
    await escape();
    expect(home()).toBeNull();
    expect(document.getElementById("sidebar")!.hasAttribute("inert")).toBe(false);
    expect(document.getElementById("chat")!.hasAttribute("inert")).toBe(false);
  });

  it("gives focus back to the Home button when Escape closes it", async () => {
    await open();
    await escape();
    expect(document.activeElement).toBe(document.querySelector("[data-home-open]"));
  });

  it("has a Close button that closes it and gives focus back", async () => {
    await open();
    const close = document.querySelector<HTMLButtonElement>("[data-home-close]")!;
    expect(close.getAttribute("aria-label")).toBe("Close");
    await act(async () => close.click());
    expect(home()).toBeNull();
    expect(document.activeElement).toBe(document.querySelector("[data-home-open]"));
  });

  it("closes on Escape though a dialog sits in the inert chat under it", async () => {
    await open();
    expect(document.getElementById("panel-under-home")).not.toBeNull();
    await escape();
    expect(home()).toBeNull();
  });

  it("starts its bots 46px under the top buttons: 42 of the grid's and 4 of the tile's", async () => {
    await open();
    expect(document.querySelector("[data-home-grid]")!.className.split(" ")).toContain("pt-[42px]");
    expect(document.querySelector("[data-home-tile]")!.className.split(" ")).toContain("pt-1");
  });

  it("offers Add agent, focused, while there is no bot yet", async () => {
    fixture.state = { ...fixture.state, bots: [] };
    await open();
    expect(document.querySelector("[data-home-view] [data-no-agents]")).not.toBeNull();
    expect(document.querySelector("[data-home-grid]")).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('[data-home-view] [data-add-agent="main"]'));
  });
});

describe("Escape on Home", () => {
  it("closes a bot's menu first and Home on the next press", async () => {
    const shut = vi.fn();
    const release = registerHomeBotMenu(() => {
      const menu = document.createElement("div");
      menu.setAttribute("role", "menu");
      document.body.append(menu);
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        window.removeEventListener("keydown", onKey);
        menu.remove();
        shut();
      };
      window.addEventListener("keydown", onKey);
    });
    await open();
    await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "ContextMenu", bubbles: true, cancelable: true })); });
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    await escape();
    expect(shut).toHaveBeenCalledTimes(1);
    expect(home()).not.toBeNull();
    await escape();
    expect(home()).toBeNull();
    release();
  });

  it("cancels a confirmation first and closes Home on the next press", async () => {
    await open();
    const dialogs = document.createElement("div");
    document.body.append(dialogs);
    const dialogRoot = createRoot(dialogs);
    const draw = (shown: boolean) => act(async () => dialogRoot.render(h(ConfirmDialog, { open: shown, title: "Delete Scout?", body: "", confirmLabel: "Delete", onCancel, onConfirm: () => {} })));
    const onCancel = vi.fn(() => { void draw(false); });
    await draw(true);
    expect(document.querySelector('[role="alertdialog"], [role="dialog"]:not(#panel-under-home)')).not.toBeNull();
    await escape();
    await act(async () => {});
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(home()).not.toBeNull();
    await escape();
    expect(home()).toBeNull();
    await act(async () => dialogRoot.unmount());
    dialogs.remove();
  });
});
