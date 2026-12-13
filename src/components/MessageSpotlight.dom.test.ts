// @vitest-environment happy-dom
import { createElement, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Message } from "@/state/store";

vi.mock("@/lib/cloud-guest", () => ({ useCanWriteIn: () => true, useReactor: () => "user" }));

const { MessageReactions } = await import("./Reactions");
const { HOLD_OPEN_MS, EXIT_MS } = await import("./MessageSpotlight");
const { MessageActions } = await import("./MessageActions");
const { BotEditorStore, initialState } = await import("@/state/store");
const { resetLocalMessageMock } = await import("@/lib/local-message-mock");
const { t } = await import("@/lib/i18n");

const reply: Message = { id: "m2", role: "bot", kind: "text", text: "Here is the plan.", at: 1, turnId: "turn-42" };
const closed = () => new Promise((resolve) => setTimeout(resolve, EXIT_MS + 50));

describe("a message's spotlight in Simple mode", () => {
  let root: Root, host: HTMLElement;
  let dispatch: ReturnType<typeof vi.fn<(action: unknown) => void>>, onReply: ReturnType<typeof vi.fn<() => void>>;
  const draw = (message: Message = reply, side: "bot" | "user" = "bot", inBubble: ReactNode = message.text) => flushSync(() => root.render(createElement(BotEditorStore, {
    value: { state: initialState, dispatch, flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} },
    children: createElement("div", { "data-message-row": "" },
      createElement(MessageActions, { side, pointerMenu: false, menu: [{ key: "pin", icon: null, label: "Pin", onSelect: () => {} }] }),
      createElement("div", { "data-chat-bubble": "simple" }, createElement("div", { className: "chat-text" }, inBubble)),
      createElement(MessageReactions, { simple: true, threadId: "t1", botId: "pepper", message, bots: [], text: message.text ?? "", side, canReact: true, canPick: side === "bot", onReply })),
  })));
  const bubble = () => host.querySelector<HTMLElement>("[data-chat-bubble]")!;
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const menuRows = () => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] [role=menuitem]')];
  const rows = () => menuRows().map((row) => row.querySelector(".truncate")?.textContent);
  const row = (label: string) => menuRows().find((each) => each.querySelector(".truncate")?.textContent === label)!;
  const rightClick = (target: Element = bubble()) => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    flushSync(() => { target.dispatchEvent(event); });
    return event;
  };
  const press = (ms: number, pointerType: string) => {
    flushSync(() => { bubble().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, isPrimary: true, pointerType })); });
    flushSync(() => { vi.advanceTimersByTime(ms); });
    flushSync(() => { bubble().dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType })); });
  };

  beforeEach(() => {
    resetLocalMessageMock();
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    dispatch = vi.fn<(action: unknown) => void>();
    onReply = vi.fn<() => void>();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    vi.useRealTimers();
    flushSync(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it("opens on right-click with the server's quick reactions and the grouped actions, and keeps the native menu away", () => {
    draw();
    expect(rightClick().defaultPrevented).toBe(true);
    expect(dialog()?.getAttribute("aria-modal")).toBe("true");
    expect([...document.querySelectorAll('[role="toolbar"] button')].map((button) => button.getAttribute("aria-label")))
      .toEqual([...["Thumbs up: yes, go ahead", "Thumbs down", "Heart", "Laughing", "Celebrate", "Eyes"].map((reaction) => t("chat.spotlight.reactWith", { reaction })), "More emoji"]);
    expect(rows()).toEqual(["Reply", "Mark as unread", "Copy", "Select text", "Copy request ID", "Report", "More actions…"]);
    expect(document.querySelectorAll('[role="menu"] [role="separator"]')).toHaveLength(3);
    expect(row("Report").textContent).toContain("Saved on this device only");
  });

  it("leaves a right-click to media and to anything in the bubble that opens its own menu", () => {
    draw(reply, "bot", createElement("span", { id: "own", onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault() }, "Own menu"));
    expect(rightClick(host.querySelector("#own")!).defaultPrevented).toBe(true);
    expect(dialog()).toBeNull();
    draw(reply, "bot", createElement("img", { alt: "Chart", src: "data:," }));
    expect(rightClick(host.querySelector("img")!).defaultPrevented).toBe(false);
    expect(dialog()).toBeNull();
  });

  it("hides Copy request ID when the message has no turn, and the reactions on a person's own message", () => {
    draw({ ...reply, role: "user", turnId: undefined }, "user");
    rightClick();
    expect(rows()).toEqual(["Reply", "Mark as unread", "Copy", "Select text", "Report", "More actions…"]);
    expect(document.querySelector('[role="toolbar"]')).toBeNull();
  });

  it("offers no reaction, reply, request ID or report on a line the server has not stored", () => {
    draw({ ...reply, id: "local-turns-7" });
    rightClick();
    expect(rows()).toEqual(["Mark as unread", "Copy", "Select text", "More actions…"]);
    expect(document.querySelector('[role="toolbar"]')).toBeNull();
  });

  it("opens from Shift+F10 on the focused row, closes on Escape and gives focus back", async () => {
    draw();
    const action = host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
    action.focus();
    flushSync(() => { action.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true })); });
    expect(dialog()?.contains(document.activeElement)).toBe(true);
    flushSync(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    await closed();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(action);
  });

  it("closes on a click outside and puts focus on the message it lifted", async () => {
    draw();
    rightClick();
    expect(bubble().style.visibility).toBe("hidden");
    flushSync(() => document.querySelector<HTMLElement>(".message-spotlight-backdrop")!.click());
    await closed();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(bubble());
    expect(bubble().style.visibility).toBe("");
  });

  it("closes at once with reduced motion", async () => {
    document.documentElement.dataset.reducedMotion = "true";
    try {
      draw();
      rightClick();
      flushSync(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(dialog()).toBeNull();
    } finally {
      delete document.documentElement.dataset.reducedMotion;
    }
  });

  it("opens after a held touch or pen press, not after a quick one and never for the mouse", () => {
    vi.useFakeTimers();
    draw();
    press(200, "touch");
    expect(dialog()).toBeNull();
    press(HOLD_OPEN_MS + 10, "mouse");
    expect(dialog()).toBeNull();
    press(HOLD_OPEN_MS + 10, "pen");
    expect(dialog()).not.toBeNull();
  });

  it("wires Reply, Mark as unread and More actions to the chat's own actions", async () => {
    draw();
    rightClick();
    flushSync(() => row("Mark as unread").click());
    await closed();
    expect(dispatch).toHaveBeenCalledWith({ type: "markUnread", botId: "pepper" });
    rightClick();
    flushSync(() => row("Reply").click());
    await closed();
    expect(onReply).toHaveBeenCalledTimes(1);
    rightClick();
    flushSync(() => row("More actions…").click());
    await closed();
    expect([...host.querySelectorAll("[role=menuitem]")].map((item) => item.textContent)).toEqual(["Pin"]);
  });

  it("adds the picked reaction as the person's own and takes it off when picked again", () => {
    draw();
    rightClick();
    flushSync(() => document.querySelector<HTMLButtonElement>('[role="toolbar"] button')!.click());
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: "messagePatched", threadId: "t1", message: expect.objectContaining({ reactions: [expect.objectContaining({ emoji: "👍", by: "user" })] }),
    }));
    draw({ ...reply, reactions: [{ emoji: "👍", by: "user", at: 2 }] });
    expect(document.querySelector('[role="toolbar"] button')?.getAttribute("aria-pressed")).toBe("true");
    flushSync(() => document.querySelector<HTMLButtonElement>('[role="toolbar"] button')!.click());
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ message: expect.objectContaining({ reactions: undefined }) }));
  });

  it("shows a bot's reaction to the person's message as a chip under it", () => {
    draw({ ...reply, role: "user", reactions: [{ emoji: "🎉", by: "pepper", name: "Pepper", at: 2 }] }, "user");
    expect(host.querySelector("[data-spotlight-chips] [data-reaction-chip]")?.getAttribute("aria-label")).toBe("Celebrate: Pepper");
  });

  it("keeps a report and a picked extra emoji on this device, and says so before and after", async () => {
    draw();
    rightClick();
    flushSync(() => row("Report").click());
    await closed();
    expect(dispatch).toHaveBeenCalledWith({ type: "notice", notice: { kind: "note", botName: null, text: "Report saved on this device only." } });
    rightClick();
    expect(row("Reported").disabled).toBe(true);
    flushSync(() => document.querySelector<HTMLButtonElement>('[aria-label="More emoji"]')!.click());
    expect(document.querySelector('[role="toolbar"] button')?.getAttribute("aria-label")).toBe("React with 😮");
    flushSync(() => document.querySelector<HTMLButtonElement>('[role="toolbar"] [aria-label="React with 🔥"]')!.click());
    await closed();
    const chip = host.querySelector<HTMLButtonElement>("[data-spotlight-chips] button[data-device-only]");
    expect(chip?.getAttribute("aria-label")).toBe("🔥: you, saved on this device only");
    expect(chip?.querySelector("svg")).not.toBeNull();
    flushSync(() => chip!.click());
    expect(host.querySelector("[data-spotlight-chips]")).toBeNull();
  });

  it("ignores stored state of the wrong shape", () => {
    localStorage.setItem("omb-local-message-mock-v1", JSON.stringify({ reactions: ["🔥"], reports: { m2: true } }));
    draw();
    rightClick();
    expect(row("Report").disabled).toBe(false);
    expect(host.querySelector("[data-spotlight-chips]")).toBeNull();
  });
});
