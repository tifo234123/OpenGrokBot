// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ dispatch: vi.fn() }));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: original.initialState, dispatch: fixture.dispatch }) };
});
vi.mock("../Avatar", () => ({ BotAvatar: ({ size }: { size: number }) => createElement("span", { "data-avatar-size": size }) }));
vi.mock("@/lib/notify", () => ({ requestNotificationPermission: vi.fn() }));

const { SettingsView } = await import("./SettingsView");

const bot = { id: "scout", name: "Scout", title: "", description: "Finds things.", notifications: false } as Bot;
let host: HTMLDivElement;
let root: Root;
const q = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
const type = (field: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  flushSync(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  flushSync(() => field.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
};

beforeEach(() => {
  fixture.dispatch.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  flushSync(() => root.render(createElement(SettingsView, { bot }, createElement("div", { "data-where": true }))));
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

describe("Simple's right-panel Settings", () => {
  it("shows a large avatar, the four labelled parts in order, and where the bot works after them", () => {
    expect(q("[data-avatar-size]").getAttribute("data-avatar-size")).toBe("72");
    expect([...host.querySelectorAll("label")].map((label) => label.textContent)).toEqual(["Name", "Label (optional)", "Description"]);
    expect(q("[data-right-panel-field=label]").getAttribute("placeholder")).toBe("Research, marketing, admin");
    expect(q("[data-right-panel-field=label]").getAttribute("maxlength")).toBe("40");
    expect(q("[data-right-panel-notifications]").textContent).toBe("NotificationsGet notified when this bot finishes or needs input");
    expect(q("[data-right-panel-notifications]").compareDocumentPosition(q("[data-where]")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("writes the name, label, description and notifications through the bot's own update", () => {
    type(q<HTMLInputElement>("[data-right-panel-field=name]"), "Scout Two");
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "updateBot", botId: "scout", patch: { name: "Scout Two" } });
    type(q<HTMLInputElement>("[data-right-panel-field=label]"), " Research ");
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "updateBot", botId: "scout", patch: { title: "Research" } });
    type(q<HTMLTextAreaElement>("[data-right-panel-field=description]"), "Finds more.");
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "updateBot", botId: "scout", patch: { description: "Finds more." } });
    flushSync(() => q('[role="switch"]').click());
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "updateBot", botId: "scout", patch: { notifications: true } });
  });

  it("keeps a name it would empty", () => {
    type(q<HTMLInputElement>("[data-right-panel-field=name]"), "  ");
    expect(fixture.dispatch).not.toHaveBeenCalled();
  });
});
