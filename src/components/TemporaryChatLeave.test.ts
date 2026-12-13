// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ api: vi.fn(), dispatch: vi.fn(), state: null as unknown }));
vi.mock("@/state/api", () => ({ api: fixture.api }));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: fixture.state, dispatch: fixture.dispatch }) };
});

import { openConversation, TemporaryChatLeave } from "./TemporaryChatLeave";

const atlas: Bot = {
  id: "atlas", threadId: "ghost", name: "Atlas", title: "", description: "", color: "purple", notifications: false, unread: false,
  busy: false, messages: [], approvalMode: "ask", modelSelection: { instanceId: "claude", model: "fake" },
  tasks: [{ threadId: "ghost", title: "New thread", createdAt: 1, temporary: true }, { threadId: "kept", title: "Kept", createdAt: 1 }],
};
const juniper: Bot = { ...atlas, id: "juniper", threadId: "j1", tasks: [{ threadId: "j1", title: "New thread", createdAt: 1 }] };
const state = (patch: Partial<AppState>) => ({ selectedId: "atlas", bots: [atlas, juniper], newChat: null, ...patch }) as AppState;

let root: Root;
let host: HTMLDivElement;
const show = async (next: AppState) => {
  fixture.state = next;
  await act(async () => root.render(createElement(TemporaryChatLeave)));
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  fixture.api.mockReset().mockResolvedValue({ bot: { id: "atlas" } });
  fixture.dispatch.mockReset();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
});

describe("openConversation", () => {
  it("names the open chat, whether it is temporary, and a blank chat in its place", () => {
    expect(openConversation(state({}))).toEqual({ botId: "atlas", threadId: "ghost", temporary: true });
    expect(openConversation(state({ newChat: { session: 1, botId: "atlas", held: [] } }))).toEqual({ botId: "atlas", threadId: "new-chat-atlas", temporary: false });
    expect(openConversation(state({ selectedId: "room" }))).toEqual({ botId: "room", threadId: null, temporary: false });
  });
});

describe("TemporaryChatLeave", () => {
  it("tells the server the person left a temporary chat for another bot", async () => {
    await show(state({}));
    await show(state({ selectedId: "juniper" }));
    expect(fixture.api).toHaveBeenCalledWith("/api/bots/atlas/tasks/ghost?left=1", { method: "DELETE" });
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "botPatched", bot: { id: "atlas" } });
  });

  it("leaves it for a blank chat of the same bot too", async () => {
    await show(state({}));
    await show(state({ newChat: { session: 1, botId: "atlas", held: [] } }));
    expect(fixture.api).toHaveBeenCalledTimes(1);
  });

  it("says nothing when history goes back on, or when a kept chat is left", async () => {
    await show(state({}));
    const kept = { ...atlas, tasks: [{ threadId: "ghost", title: "New thread", createdAt: 1 }] };
    await show(state({ bots: [kept, juniper] }));
    await show(state({ bots: [kept, juniper], selectedId: "juniper" }));
    expect(fixture.api).not.toHaveBeenCalled();
  });
});
