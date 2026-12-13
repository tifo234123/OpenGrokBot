// @vitest-environment happy-dom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot } from "@/state/store";
import type { NewChat } from "@/state/new-chat";

const fixture = vi.hoisted(() => ({ dispatch: vi.fn(), newChat: null as unknown }));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: { ...original.initialState, newChat: fixture.newChat }, dispatch: fixture.dispatch }) };
});

import { composerChatOptions, useChatOptions } from "./ComposerChatOptions";

function Harness({ bot: shown }: { bot: Bot }) {
  return composerChatOptions({ bot: shown, options: useChatOptions(shown)!, className: "size-8", dispatch: fixture.dispatch });
}

const bot: Bot = {
  id: "atlas", threadId: "atlas-thread", name: "Atlas", title: "", description: "",
  color: "purple", notifications: false, unread: false, busy: false, messages: [], approvalMode: "ask",
  modelSelection: { instanceId: "claude", model: "fake" }, replyStyle: "conversational",
  tasks: [{ threadId: "atlas-thread", title: "New thread", createdAt: 1 }],
};

let root: Root;
let host: HTMLDivElement;
const render = async (shown: Bot) => act(async () => root.render(createElement(Harness, { bot: shown })));
const history = () => host.querySelector<HTMLButtonElement>("[data-composer-history]")!;
const styleTrigger = () => host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
const row = (key: string) => document.querySelector<HTMLButtonElement>(`[data-menu-key="${key}"]`)!;
const updates = () => fixture.dispatch.mock.calls.map(([action]) => action);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  document.documentElement.dataset.reducedMotion = "true";
  fixture.dispatch.mockReset();
  fixture.newChat = null;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("the History toggle", () => {
  it("is a pressed toggle while history is on, and turns it off for this chat", async () => {
    await render(bot);
    expect(history().tagName).toBe("BUTTON");
    expect(history().getAttribute("aria-label")).toBe("History");
    expect(history().getAttribute("aria-pressed")).toBe("true");
    expect(history().title).toBe("History is on: this chat is kept. Turn it off for a temporary chat");
    await act(async () => history().click());
    expect(updates()).toEqual([{ type: "updateTask", botId: "atlas", threadId: "atlas-thread", patch: { temporary: true } }]);
  });

  it("turns history back on in a temporary chat", async () => {
    await render({ ...bot, tasks: [{ threadId: "atlas-thread", title: "New thread", createdAt: 1, temporary: true }],
      messages: [{ id: "m1", role: "user", kind: "text", text: "hi", at: 1 }] as Bot["messages"] });
    expect(history().getAttribute("aria-pressed")).toBe("false");
    expect(history().dataset.composerHistory).toBe("off");
    await act(async () => history().click());
    expect(updates()).toEqual([{ type: "updateTask", botId: "atlas", threadId: "atlas-thread", patch: { temporary: false } }]);
  });

  it("stays focusable but does nothing once the person has written in a kept chat", async () => {
    await render({ ...bot, messages: [{ id: "m1", role: "user", kind: "text", text: "hi", at: 1 }] as Bot["messages"] });
    expect(history().getAttribute("aria-disabled")).toBe("true");
    expect(history().disabled).toBe(false);
    expect(history().title).toBe("History can be turned off only before your first message. Start a new chat for a temporary one");
    await act(async () => history().click());
    expect(updates()).toEqual([]);
  });

  it("reads a blank chat's choice from what it holds until its first send", async () => {
    const blank: NewChat = { session: 1, botId: "atlas", held: [{ type: "updateTask", botId: "atlas", threadId: "new-chat-atlas", patch: { temporary: true } }] };
    fixture.newChat = blank;
    await render({ ...bot, threadId: "new-chat-atlas" });
    expect(history().getAttribute("aria-pressed")).toBe("false");
    await act(async () => history().click());
    expect(updates()).toEqual([{ type: "updateTask", botId: "atlas", threadId: "new-chat-atlas", patch: { temporary: false } }]);
  });
});

describe("the reply style control", () => {
  it("names the style the chat runs on and opens from the keyboard on the bot's own setting", async () => {
    await render(bot);
    expect(styleTrigger().getAttribute("aria-label")).toBe("Reply style: Conversational");
    expect(styleTrigger().textContent).toBe("A");
    await act(async () => {
      styleTrigger().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
    expect(menu.getAttribute("aria-label")).toBe("Reply style for this chat");
    const rows = [...menu.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    expect(rows.map((one) => [one.dataset.menuKey, one.getAttribute("aria-checked")])).toEqual([["bot", "true"], ["default", "false"], ["conversational", "false"]]);
    expect(row("bot").textContent).toContain("As set for Atlas");
    expect(row("bot").textContent).toContain("Conversational, the bot's own setting");
    expect(document.activeElement).toBe(rows[0]);
  });

  it("overrides the bot for this chat, and follows it again", async () => {
    await render(bot);
    await act(async () => styleTrigger().click());
    await act(async () => row("default").click());
    expect(updates()).toEqual([{ type: "updateTask", botId: "atlas", threadId: "atlas-thread", patch: { replyStyle: "default" } }]);
    fixture.dispatch.mockReset();
    await render({ ...bot, tasks: [{ threadId: "atlas-thread", title: "New thread", createdAt: 1, replyStyle: "default" }] });
    expect(styleTrigger().getAttribute("aria-label")).toBe("Reply style: Default");
    expect(styleTrigger().className).toContain("text-accent");
    await act(async () => styleTrigger().click());
    expect(row("default").getAttribute("aria-checked")).toBe("true");
    await act(async () => row("bot").click());
    expect(updates()).toEqual([{ type: "updateTask", botId: "atlas", threadId: "atlas-thread", patch: { replyStyle: null } }]);
  });
});
