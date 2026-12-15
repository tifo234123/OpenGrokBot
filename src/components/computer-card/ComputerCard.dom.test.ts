// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { publishLiveFrame } from "@/lib/live-events";
import { initialState, StoreContext, type AppState, type Bot } from "@/state/store";
import { ComputerBadgePill } from "./ComputerCard";
import { PcExpandedView } from "./PcExpandedView";
import { PcThumbnail } from "./PcThumbnail";
import { ScreenPointers } from "./ScreenPointers";

let container: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const look = { name: "Scout", color: "teal" as const };
const bot = { id: "scout", name: "Scout", color: "teal", threadId: "t1", messages: [], tasks: [] } as unknown as Bot;

async function render(node: ReturnType<typeof createElement>, bots: Bot[] = [bot]) {
  const value = { state: { ...initialState, bots } as AppState, dispatch: vi.fn(), flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} };
  await act(async () => root.render(createElement(StoreContext.Provider, { value }, node)));
}
const style = (who: string) => document.querySelector<HTMLElement>(`[data-pc-pointer="${who}"]`)?.style;

describe("the badge", () => {
  it.each([
    ["needed", "Action needed", false],
    ["control", "You're in control", true],
    ["working", "Working", false],
  ] as const)("%s reads %s", async (badge, label, dot) => {
    await render(createElement(ComputerBadgePill, { badge }));
    expect(container.textContent).toBe(label);
    expect(container.querySelector(".pc-badge-dot") !== null).toBe(dot);
    expect(container.querySelector(".pc-badge-icon") !== null).toBe(!dot);
  });
});

describe("the pointers", () => {
  it("glides the person's pointer in half a second and labels it You", async () => {
    await render(createElement(ScreenPointers, { you: { who: "you", x: 0.25, y: 0.5, at: 1000 }, bots: [] }));
    expect(style("you")?.getPropertyValue("--pc-x")).toBe("0.25");
    expect(style("you")?.getPropertyValue("--pc-y")).toBe("0.5");
    expect(style("you")?.getPropertyValue("--pc-travel")).toBe("500ms");
    expect(document.querySelector('[data-pc-pointer="you"]')?.textContent).toBe("You");
    expect(style("bot")).toBeUndefined();
  });

  it("moves the bot's pointer over the time between its actions, never over half a second", async () => {
    const at = (x: number, ms: number) => ({ you: null, bots: [{ id: "scout", look, pointer: { who: "bot" as const, x, y: 0.5, at: ms } }] });
    await render(createElement(ScreenPointers, at(0.1, 1000)));
    expect(style("bot")?.getPropertyValue("--pc-travel")).toBe("0ms");
    await render(createElement(ScreenPointers, at(0.2, 1300)));
    expect(style("bot")?.getPropertyValue("--pc-travel")).toBe("300ms");
    await render(createElement(ScreenPointers, at(0.3, 4000)));
    expect(style("bot")?.getPropertyValue("--pc-travel")).toBe("500ms");
  });

  it("draws one pointer per bot, each named, and drops the names and You on a thumbnail", async () => {
    const two = [
      { id: "scout", look, pointer: { who: "bot" as const, x: 0.2, y: 0.3, at: 1 } },
      { id: "pepper", look: { name: "Pepper", color: "orange" as const }, pointer: { who: "bot" as const, x: 0.6, y: 0.4, at: 1 } },
    ];
    await render(createElement(ScreenPointers, { you: { who: "you", x: 0.1, y: 0.1, at: 1 }, bots: two }));
    expect([...document.querySelectorAll(".pc-tag-name")].map((one) => one.textContent)).toEqual(["Scout", "Pepper"]);
    await render(createElement(ScreenPointers, { you: { who: "you", x: 0.1, y: 0.1, at: 1 }, bots: two, compact: true }));
    expect(document.querySelectorAll(".pc-tag-name")).toHaveLength(0);
    expect(document.querySelectorAll(".pc-tag-mascot")).toHaveLength(2);
    expect(document.querySelector('[data-pc-pointer="you"]')?.textContent).toBe("");
  });
});

describe("the panel's thumbnail", () => {
  it("shows the monitor placeholder and its caption before any frame", async () => {
    await render(createElement(PcThumbnail, { botId: "scout", threadId: "t1", bot: look }));
    expect(container.querySelector(".pc-screen-empty")).not.toBeNull();
    expect(container.querySelector("figcaption")?.textContent).toBe("Scout's screen");
  });

  it("shows this conversation's live frames and pointers, not another's", async () => {
    await render(createElement(PcThumbnail, { botId: "scout", threadId: "t1", bot: look }));
    await act(async () => publishLiveFrame({ kind: "screen", botId: "scout", threadId: "t2", png: "OTHER", mime: "image/jpeg" }));
    expect(container.querySelector("img")).toBeNull();
    await act(async () => publishLiveFrame({ kind: "screen", botId: "scout", threadId: "t1", png: "MINE", mime: "image/jpeg" }));
    expect(container.querySelector("img")?.getAttribute("src")).toBe("data:image/jpeg;base64,MINE");
    await act(async () => publishLiveFrame({ kind: "pointer", botId: "scout", threadId: "t1", who: "you", x: 0.4, y: 0.6, at: 5 }));
    expect(style("you")?.getPropertyValue("--pc-x")).toBe("0.4");
  });

  it("opens the full view on the picture the thumbnail showed", async () => {
    await render(createElement(PcThumbnail, { botId: "scout", threadId: "t4", bot: look }));
    await act(async () => publishLiveFrame({ kind: "screen", botId: "scout", threadId: "t4", png: "SEEN", mime: "image/jpeg" }));
    await act(async () => container.querySelector<HTMLButtonElement>("button[data-pc-screen]")!.click());
    expect(document.querySelector("[data-pc-starting]")).toBeNull();
    expect(document.querySelector(".pc-expanded-stage img")?.getAttribute("src")).toBe("data:image/jpeg;base64,SEEN");
  });

  it("opens the full view on a click", async () => {
    await render(createElement(PcThumbnail, { botId: "scout", threadId: "t1", bot: look, still: "data:image/png;base64,A" }));
    await act(async () => container.querySelector<HTMLButtonElement>("button[data-pc-screen]")!.click());
    expect(document.querySelector("[data-pc-expanded]")).not.toBeNull();
  });
});

describe("the full view", () => {
  it("starts with the white mascot and dots, then shows the first frame", async () => {
    const onClose = vi.fn();
    await render(createElement(PcExpandedView, { botId: "scout", threadId: "t3", bot: look, from: null, onClose }));
    expect(document.querySelector("[data-pc-starting]")?.textContent).toBe("Starting the desktop…");
    expect(document.querySelectorAll(".pc-dots > span")).toHaveLength(3);
    await act(async () => publishLiveFrame({ kind: "screen", botId: "scout", threadId: "t3", png: "F", mime: "image/jpeg" }));
    expect(document.querySelector("[data-pc-starting]")).toBeNull();
    expect(document.querySelector(".pc-expanded-stage img")?.getAttribute("src")).toBe("data:image/jpeg;base64,F");
  });

  it("closes from its collapse button", async () => {
    const onClose = vi.fn();
    await render(createElement(PcExpandedView, { botId: "scout", threadId: "t1", bot: look, from: null, onClose, still: "data:image/png;base64,A" }));
    await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="Close the full view"]')!.click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
