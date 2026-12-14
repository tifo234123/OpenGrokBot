import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import type { Bot, InstanceInfo, Message } from "@/state/store";

const mode = vi.hoisted(() => {
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
  return { advanced: false };
});
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({
    state: { ...original.initialState, instances: [{ instanceId: "test", driverKind: "codex", displayName: "Test" } as InstanceInfo] },
    dispatch: vi.fn(),
  }) };
});
vi.mock("./DesktopCapabilities", async (importOriginal) => ({
  ...await importOriginal<typeof import("./DesktopCapabilities")>(),
  useDesktopCapabilities: () => ({ capabilities: { dictation: { available: false }, host: { packaged: true, platform: "other" }, localComputer: { available: false, reasonCode: "cua-driver-unavailable", message: "" } }, ready: true }),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => mode.advanced, setAdvancedMode: vi.fn() }));
vi.mock("./ModelPicker", () => ({ ModelPicker: () => createElement("span") }));
vi.mock("./ApprovalModeSelector", () => ({ ApprovalModeSelector: () => createElement("span") }));

const { ChatView } = await import("./ChatView");
const { clearTurnsCallRowsForTest, joinTurnsCall, leaveTurnsCall, noteTurnsCallLine } = await import("@/lib/turns-call-log");
afterAll(() => vi.unstubAllGlobals());
afterEach(() => {
  mode.advanced = false;
  clearTurnsCallRowsForTest();
});

const typed: Message = { id: "m1", role: "user", kind: "text", text: "typed words", at: 1_700_000_000_000 };
const bot: Bot = {
  id: "bot", threadId: "t1", name: "Pepper", title: "", description: "", color: "green",
  notifications: true, unread: false, busy: false, messages: [typed],
  modelSelection: { instanceId: "test", model: "m" },
};

async function keepCall() {
  joinTurnsCall("bot", "t1", 1_700_000_100_000);
  noteTurnsCallLine("bot", "bot", "Here's today.");
  leaveTurnsCall("bot", "t1");
  await Promise.resolve();
}

describe("a Take turns call kept on this device", () => {
  it("is drawn as a row in the Simple chat", async () => {
    expect(renderToStaticMarkup(createElement(ChatView, { bot }))).not.toContain('data-testid="call-record"');
    await keepCall();
    const markup = renderToStaticMarkup(createElement(ChatView, { bot }));
    expect(markup).toContain('data-call-record="this-device"');
    expect(markup).toContain("On this device only");
    expect(markup.indexOf('data-call-record="this-device"')).toBeGreaterThan(markup.indexOf("typed words"));
  });

  it("is not drawn in Advanced mode", async () => {
    mode.advanced = true;
    await keepCall();
    const markup = renderToStaticMarkup(createElement(ChatView, { bot }));
    expect(markup).toContain("typed words");
    expect(markup).not.toContain('data-testid="call-record"');
  });
});
