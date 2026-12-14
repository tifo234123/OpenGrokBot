// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { Bot, InstanceInfo, Message } from "@/state/store";

vi.mock("./DesktopCapabilities", async (importOriginal) => ({
  ...await importOriginal<typeof import("./DesktopCapabilities")>(),
  useDesktopCapabilities: () => ({ capabilities: { dictation: { available: false }, host: { packaged: true, platform: "other" }, localComputer: { available: false } }, ready: true }),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/cloud-guest", () => ({ useCanWriteIn: () => true, useReactor: () => "user", useSpeakerViewer: () => null }));
vi.mock("./ModelPicker", () => ({ ModelPicker: () => null }));

const { ChatView } = await import("./ChatView");
const { OpenExchangeContext } = await import("./HandoffExchange");
const { setAdvancedMode } = await import("@/lib/interface-mode");
const { BotEditorStore, initialState } = await import("@/state/store");

const pepper = { botId: "pepper", name: "Pepper", color: "green" as const };
const atlasFrom = { botId: "atlas", name: "Atlas", color: "yellow" as const };
const chain = (rows: Message[]) => rows.map((row, index) => ({ ...row, parentId: index ? rows[index - 1]!.id : undefined }));

async function lines(messages: Message[], onTestFinished: (fn: () => Promise<void>) => void) {
  const bot: Bot = {
    id: "pepper", threadId: "pepper-thread", name: "Pepper", title: "", description: "", color: "green",
    notifications: true, unread: false, busy: false, messages, activeLeafId: messages.at(-1)?.id, modelSelection: { instanceId: "test", model: "m" },
  };
  const atlas: Bot = {
    id: "atlas", threadId: "atlas-thread", name: "Atlas", title: "", description: "", color: "yellow",
    notifications: true, unread: false, busy: false, messages: [], modelSelection: { instanceId: "test", model: "m" },
    tasks: [{ threadId: "atlas-work", title: "Weekly post", createdAt: 1, busy: false, activity: "idle", modelSelection: { instanceId: "test", model: "m" }, approvalMode: "ask" }],
  };
  const value = {
    state: {
      ...initialState, connected: true, selectedId: bot.id, bots: [bot, atlas],
      instances: [{ instanceId: "test", driverKind: "codex", displayName: "Test", snapshot: { state: "available" } } as InstanceInfo],
    },
    dispatch: vi.fn(), flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {},
  };
  setAdvancedMode(false);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  onTestFinished(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });
  const children = createElement(OpenExchangeContext, { value: vi.fn() }, createElement(ChatView, { bot }));
  await act(async () => root.render(createElement(BotEditorStore, { value, children })));
  return [...host.querySelectorAll("[data-event-line]")].map((line) => `${line.getAttribute("data-event-line")} ${line.querySelector(".event-line-name")?.textContent}`);
}

it("states a finished hand-off once for the ask and once for the reply, as Simple mode's event lines", async ({ onTestFinished }) => {
  const rows = chain([
    { id: "u1", role: "user", kind: "text", text: "Hand the summary to Atlas.", at: 1 },
    { id: "sent", role: "bot", kind: "activity", at: 2, tool: { name: "Asked Atlas", ok: true },
      threadRef: { botId: "atlas", threadId: "atlas-work", title: "Weekly post" }, from: pepper, handoff: { id: "h1", state: "done", at: 4 } } as Message,
    { id: "back", role: "bot", kind: "activity", at: 3, tool: { name: "Atlas replied", ok: true, output: "Drafts are ready." },
      roomRequest: { id: "h1", phase: "result" }, from: atlasFrom, threadRef: { botId: "atlas", threadId: "atlas-work", title: "Weekly post" } } as Message,
    { id: "room", role: "bot", kind: "activity", at: 5, tool: { name: "Atlas replied", ok: true, output: "Posted." },
      roomRequest: { id: "h2", phase: "result" }, comm: { groupId: "g", threadId: "g-thread", withBotId: "atlas", withName: "Atlas", withColor: "yellow" } } as Message,
    { id: "b1", role: "bot", kind: "text", text: "Done.", at: 6 },
  ]);
  expect(await lines(rows, onTestFinished)).toEqual(["messaged Atlas", "message-from Atlas", "message-from Atlas"]);
});
