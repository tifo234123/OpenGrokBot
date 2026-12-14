// @vitest-environment happy-dom
// Simple mode's composer: one pill with a round + (attach, Work until done or Finish together, Teach a task), a chip for a
// mode only while this conversation turns it on, and one round button in the bot's tone that calls, sends or stops.
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot, Group } from "@/state/store";
import { restoreComposerDraft } from "@/lib/drafts";
import { setCallMode } from "@/lib/call-mode";
import { BOT_BUTTON } from "@/lib/bot-button";

const fixture = vi.hoisted(() => ({
  advanced: false,
  admin: true,
  agentsMcp: true,
  dispatch: vi.fn(),
  call: null as Record<string, unknown> | null,
  groupCall: null as Record<string, unknown> | null,
  liveCall: null as unknown,
  config: undefined as unknown,
}));
const dictation = vi.hoisted(() => ({ ready: false, recording: false, stop: vi.fn() }));
vi.mock("@/lib/use-composer-dictation", () => ({ useComposerDictation: () => ({
  recording: dictation.recording, ready: dictation.ready, speechError: null, dismissSpeechError: () => {}, toggle: () => {}, stop: dictation.stop,
}) }));
const ENGINE = "claude-3f0c2b1e-9d1a-4c55-8a51-0a3a6f1e2b7c";
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({
    state: { ...original.initialState, config: fixture.config ?? original.initialState.config, bots: [bot, peer], liveCall: fixture.liveCall, instances: [{
      instanceId: ENGINE, driverKind: "claudeAgent", displayName: "Claude", capabilities: { agentsMcp: fixture.agentsMcp },
    }] },
    dispatch: fixture.dispatch,
  }) };
});
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/cloud-guest", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/cloud-guest")>(), useReactor: () => "user" }));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => fixture.admin }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => fixture.advanced, setAdvancedMode: vi.fn() }));
vi.mock("./CallView", () => ({ CallButton: (props: Record<string, unknown>) => {
  fixture.call = props;
  return null;
} }));
vi.mock("./GroupCallView", () => ({ GroupCallButton: (props: Record<string, unknown>) => {
  fixture.groupCall = props;
  return null;
} }));

import { Composer } from "./Composer";

const bot: Bot = {
  id: "atlas", threadId: "atlas-thread", name: "Atlas", title: "", description: "",
  color: "purple", notifications: false, unread: false, busy: false, messages: [], approvalMode: "ask",
  modelSelection: { instanceId: ENGINE, model: "fake" },
};
const peer: Bot = { ...bot, id: "juniper", threadId: "juniper-thread", name: "Juniper", color: "teal" };
const room: Group = {
  id: "room", threadId: "room-thread", name: "Launch planning", memberIds: [bot.id, peer.id],
  defaultResponder: { kind: "member", botId: bot.id }, bulletin: "", unread: false,
  createdAt: 1, setupCompletedAt: 1, messages: [],
};

let root: Root;
let container: HTMLDivElement;
const render = (props: Parameters<typeof Composer>[0]) => flushSync(() => root.render(createElement(Composer, props)));
const plus = () => container.querySelector<HTMLElement>("[data-composer-plus]")?.closest("button") ?? null;
const menu = () => document.body.querySelector<HTMLElement>("[data-composer-menu]");
const popover = () => document.body.querySelector<HTMLElement>('[data-sidebar-popover-menu="anchored"]');
const item = (key: string) => document.body.querySelector<HTMLButtonElement>(`[data-menu-key="${key}"]`);
const click = (element: Element | null) => {
  if (!element) throw new Error("nothing to click");
  flushSync(() => (element as HTMLElement).click());
};
/** The bot's own button: its bubble's fill and ink, with the darker hover and press steps. */
function expectLightDisc(button: HTMLElement | null) {
  expect(button?.className.split(" ")).not.toContain(BOT_BUTTON);
  expect(button?.style.backgroundColor).toBe("var(--color-ink)");
  expect(button?.style.color).toBe("var(--color-app)");
}
function expectBotAccent(button: HTMLElement | null) {
  expect(button?.style.backgroundColor).toBe("var(--bot-accent, var(--color-accent))");
  expect(button?.style.color).toBe("var(--bot-accent-ink, var(--color-accent-ink))");
}
const sendButton = () => container.querySelector<HTMLButtonElement>('button[aria-label="Send message"]');

function openPlus() {
  click(plus());
  expect(menu()).not.toBeNull();
}

beforeEach(() => {
  fixture.advanced = false;
  dictation.ready = false;
  dictation.recording = false;
  fixture.admin = true;
  fixture.agentsMcp = true;
  fixture.liveCall = null;
  fixture.config = undefined;
  setCallMode("turns");
  fixture.call = null;
  fixture.groupCall = null;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
  for (const id of [`bot:${bot.id}:${bot.threadId}`, `group:${room.id}:${room.threadId}`]) restoreComposerDraft(id, { text: "", attachments: [] });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  flushSync(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the Simple composer in a bot chat", () => {
  it("is one pill: a round + with three rows, the field, and one light round button", () => {
    render({ bot });
    expect(plus()?.getAttribute("aria-label")).toBe("Add");
    const pill = container.querySelector('[data-tour="composer"]')!.className.split(" ");
    expect(pill).toEqual(expect.arrayContaining(["rounded-[22px]", "bg-composer", "p-1.5", "ring-[0.5px]", "hover:ring-ink/[0.22]", "focus-within:ring-ink/[0.22]",
      "[transition:border-radius_300ms,box-shadow_150ms]"]));
    expect(pill.filter((name) => name.startsWith("shadow"))).toEqual(["shadow-(--shadow-composer)"]);
    expect(pill).toContain("composer-shell");
    expect(container.querySelector("[data-composer-row]")!.className).not.toContain("flex-wrap");
    expect(container.querySelector("[data-composer-actions]")!.className.split(" ")).toContain("gap-2");
    expect(container.querySelector("[data-composer-plus]")!.className.split(" ")).toEqual(expect.arrayContaining(["size-8", "bg-ink/[0.06]", "inset-ring-[0.5px]", "inset-ring-ink/[0.08]", "text-ink-tertiary"]));
    expect(container.querySelector('button[aria-label="Attach a file"]')).toBeNull();
    expect(container.querySelector("[data-goal-chip]")).toBeNull();
    expect(container.querySelector("[data-approval-chip]")).toBeNull();
    expect(fixture.call).toMatchObject({ bot: { id: "atlas" }, placement: "composer", fill: "var(--color-ink)", ink: "var(--color-app)" });
    openPlus();
    expect([...menu()!.querySelectorAll("[data-menu-key]")].map((row) => row.getAttribute("data-menu-key"))).toEqual(["attach:media", "attach:file", "goal", "teach"]);
    expect([...menu()!.querySelectorAll("[data-menu-key]")].map((row) => row.textContent)).toEqual(["Photos or videos", "Choose files", "Work until done", "Teach a task"]);
    const row = menu()!.querySelector("[data-menu-key='attach:file']")!;
    expect(row.className.split(" ")).toEqual(expect.arrayContaining(["h-12", "gap-3", "text-[15px]"]));
    const plate = row.querySelector<HTMLElement>("[data-attach-plate]")!;
    expect(plate.getAttribute("data-attach-plate")).toBe("blue");
    expect(plate.className.split(" ")).toEqual(expect.arrayContaining(["size-8", "rounded-full"]));
    expect(plate.style.backgroundColor).toBe("var(--identity-blue)");
    expect(plate.style.color).toBe("var(--color-app)");
    expect([...menu()!.querySelectorAll("[data-attach-plate]")].map((each) => each.getAttribute("data-attach-plate"))).toEqual(["green", "blue"]);
    expect(menu()!.querySelector("[data-menu-key='goal'] [data-attach-plate]")).toBeNull();
    expect(menu()!.className.split(" ")).toEqual(expect.arrayContaining(["composer-glass-menu", "glass-surface", "w-[275px]", "bottom-0", "start-0"]));
  });

  it("has no place picker, and only marks a conversation an Advanced choice put somewhere other than its bot", () => {
    const onVm = { ...bot, computer: "vm" as const };
    const chat = (surface?: "cloud" | "vm", surfaceAuto?: true) => ({ ...onVm, tasks: [{ threadId: bot.threadId, title: "Chat", createdAt: 1, surface, surfaceAuto }] });
    render({ bot: chat() });
    expect(container.querySelector('[data-testid="place-chip"]')).toBeNull();
    expect(container.querySelector('[data-testid="place-mark"]')).toBeNull();
    openPlus();
    expect([...menu()!.querySelectorAll("[data-menu-key]")].map((row) => row.getAttribute("data-menu-key"))).toEqual(["attach:media", "attach:file", "goal", "teach"]);
    expect(document.body.textContent).not.toContain("Works on");

    for (const [shown, marked] of [[chat("cloud"), true], [chat("vm"), false], [chat("cloud", true), false]] as const) {
      flushSync(() => root.unmount());
      root = createRoot(container);
      render({ bot: shown });
      const mark = container.querySelector<HTMLElement>('[data-testid="place-mark"]');
      expect(Boolean(mark), JSON.stringify(shown.tasks)).toBe(marked);
      expect(container.querySelector('[data-testid="place-chip"]')).toBeNull();
      if (!mark) continue;
      expect(mark.getAttribute("aria-label")).toBe("Where this conversation works: Cloud desktop");
      expect(mark.closest("button")).toBeNull();
      expect(mark.querySelector("button, [role=menu], [tabindex]")).toBeNull();
    }
    expect(fixture.dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: "updateTask" }));
  });

  it("starts a /learn draft from Teach a task, ahead of anything already typed", () => {
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: "how I file expenses", attachments: [] });
    render({ bot });
    openPlus();
    click(item("teach"));
    expect(container.querySelector("textarea")!.value).toBe("/learn how I file expenses");
  });

  it("offers photos or videos and any file from the + even where attaching is all it holds", () => {
    fixture.config = { features: { skillAuthoring: false } };
    const picked: (string | null)[] = [];
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) { picked.push(this.getAttribute("accept")); });
    render({ group: { ...room, dm: true }, members: [bot, peer] });
    openPlus();
    expect([...menu()!.querySelectorAll("[data-menu-key]")].map((row) => row.getAttribute("data-menu-key"))).toEqual(["attach:media", "attach:file"]);
    click(item("attach:media"));
    openPlus();
    click(item("attach:file"));
    expect(picked).toEqual(["image/*,video/*", null]);
  });

  it("offers the camera rows only where a camera can be opened, and never in the desktop app", () => {
    vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: vi.fn(() => new Promise(() => {})) } });
    render({ bot });
    openPlus();
    expect([...menu()!.querySelectorAll("[data-menu-key]")].map((row) => row.getAttribute("data-menu-key"))).toEqual(["attach:media", "attach:photo", "attach:scan", "attach:file", "goal", "teach"]);
    click(item("attach:scan"));
    expect(document.body.querySelector("[data-composer-camera='scan']")?.getAttribute("aria-label")).toBe("Scan a document");
    flushSync(() => root.unmount());
    root = createRoot(container);
    vi.stubGlobal("ogb", { platform: "win32" });
    render({ bot });
    openPlus();
    expect(item("attach:photo")).toBeNull();
    expect(item("attach:scan")).toBeNull();
  });

  it("returns focus to the + when the camera is dismissed with Escape or Close", () => {
    vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: vi.fn(() => new Promise(() => {})) } });
    render({ bot });
    const camera = () => document.body.querySelector<HTMLElement>("[data-composer-camera='photo']");
    const dismissals = [
      () => camera()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
      () => camera()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click(),
    ];
    for (const dismiss of dismissals) {
      openPlus();
      item("attach:photo")!.focus();
      click(item("attach:photo"));
      expect(camera()).not.toBeNull();
      flushSync(dismiss);
      expect(camera()).toBeNull();
      expect(document.activeElement).toBe(plus());
    }
  });

  it("keeps the mic at 36px whether or not it is recording", () => {
    dictation.ready = true;
    for (const recording of [false, true]) {
      dictation.recording = recording;
      render({ bot });
      const sizes = container.querySelector('[data-composer-end="mic"]')!.className.split(" ").filter((name) => name.startsWith("size-"));
      expect(sizes, recording ? "recording" : "idle").toEqual(["size-9"]);
    }
  });

  it("keeps the plain placeholder while the bot works and says what Send does in the bot's terms", () => {
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: "and this", attachments: [] });
    render({ bot: { ...bot, busy: true } });
    expect(container.querySelector("textarea")!.getAttribute("placeholder")).toBe("Message Atlas");
    const send = container.querySelector<HTMLButtonElement>('button[aria-label="Sends when Atlas is done"]')!;
    expect(send.getAttribute("title")).toBe("Sends when Atlas is done");
    expect(send.style.backgroundColor).toBe("");
    expect(send.className.split(" ")).toEqual(expect.arrayContaining(["bg-raised", "text-ink-secondary"]));
    expect(send.className).not.toContain("hover:opacity-90");
  });

  it("invites a message while History is on, says when it is off, with the History and reply style controls beside the field, and none in a room", () => {
    render({ bot: { ...bot, tasks: [{ threadId: bot.threadId, title: "New thread", createdAt: 1, temporary: true }] } });
    expect(container.querySelector("textarea")!.getAttribute("placeholder")).toBe("History is off");
    expect(container.querySelector("textarea")!.getAttribute("aria-label")).toBe("Message Atlas");
    expect(container.querySelector("[data-composer-history]")?.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector('[aria-label="Reply style: Default"]')).not.toBeNull();
    render({ group: room, members: [bot, peer] });
    expect(container.querySelector("[data-composer-chat-options]")).toBeNull();
  });

  it("rounds its corners in from 22 to 18 once the message takes a second line", () => {
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: "one\ntwo", attachments: [] });
    render({ bot });
    const pill = container.querySelector('[data-tour="composer"]')!;
    expect(pill.hasAttribute("data-multiline")).toBe(true);
    expect(pill.className.split(" ")).toContain("rounded-[18px]");
  });

  it("sets the composer on plain canvas from its middle down, with no fade above it", () => {
    render({ bot });
    const backdrop = container.querySelector("[data-composer-backdrop]")!.className.split(" ");
    expect(backdrop).toEqual(expect.arrayContaining(["bg-app", "top-1/2", "-bottom-4", "-left-4", "-right-4"]));
    expect(backdrop).not.toContain("top-0");
    expect(backdrop.some((name) => /gradient|blur|^from-|^to-|^opacity/.test(name))).toBe(false);
  });

  it("attaches through the same file picker as the paperclip", () => {
    const picker = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    render({ bot });
    openPlus();
    click(item("attach:file"));
    expect(picker).toHaveBeenCalledOnce();
    expect(plus()?.getAttribute("aria-expanded")).toBe("false");
  });

  it("turns its round button into Send while there is text, filled with the chat's bot colour", () => {
    render({ bot });
    expect(sendButton()).toBeNull();
    fixture.call = null;
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: "hello", attachments: [] });
    render({ bot });
    const send = sendButton()!;
    expect(send.className.split(" ")).toEqual(expect.arrayContaining(["size-9", "composer-send-in", "hover:opacity-90", "disabled:opacity-40"]));
    expectBotAccent(send);
    expect(send.className).not.toMatch(/\bbg-accent\b|brightness/);
    expect(fixture.call).toBeNull();
  });

  it("keeps Call beside Stop while the bot works, including while typing", () => {
    const busy = { ...bot, busy: true };
    render({ bot: busy });
    const slot = container.querySelector<HTMLButtonElement>('[data-composer-stop="slot"]')!;
    expect(slot.getAttribute("aria-label")).toBe("Stop this turn");
    expectLightDisc(slot);
    expect(fixture.call).toMatchObject({ bot: { id: "atlas" }, placement: "composer" });
    click(slot);
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "interrupt", botId: "atlas", threadId: "atlas-thread" });

    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: "and also this", attachments: [] });
    fixture.call = null;
    render({ bot: busy });
    expect(container.querySelector('[data-composer-stop="beside"]')).not.toBeNull();
    expect(container.querySelector('[data-composer-stop="slot"]')).toBeNull();
    expect(fixture.call).toMatchObject({ bot: { id: "atlas" }, placement: "composer" });
  });

  it("shows the approval level as a chip only while this conversation overrides the bot, in the panel's words", () => {
    render({ bot: { ...bot, approvalMode: "full" } });
    expect(container.querySelector("[data-approval-chip]")).toBeNull();
    const task = { threadId: bot.threadId, title: "New thread", createdAt: 1 };
    render({ bot: { ...bot, tasks: [{ ...task, approvalMode: "full" }] } });
    const chip = container.querySelector("[data-approval-chip]")!;
    expect(chip.getAttribute("data-approval-chip")).toBe("full");
    expect(chip.textContent).toBe("Full access");
    click(chip.closest("button"));
    const level = popover()!;
    expect(level.textContent).toContain("Ask for approval");
    expect(level.textContent).toContain("Command allowlist");
    expect(level.querySelector('[data-menu-key="approval:full"] .lucide-check')).not.toBeNull();
    click(level.querySelector('[data-menu-key="approval:ask"]'));
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "updateTask", botId: "atlas", threadId: "atlas-thread", patch: { approvalMode: "ask" } });
  });

  it("shows Work until done as a chip with a × only while it is on, and turns it off from there", () => {
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: "", attachments: [], channelMode: "goal" });
    render({ bot });
    const chip = container.querySelector<HTMLButtonElement>("[data-goal-chip]")!;
    expect(chip.textContent).toBe("Work until done");
    expect(chip.querySelector(".lucide-x")).not.toBeNull();
    expect(chip.getAttribute("aria-label")).toBe("Turn off Work until done");
    expect(chip.hasAttribute("aria-pressed")).toBe(false);
    expect(chip.className.split(" ")).toEqual(expect.arrayContaining(["h-7", "gap-1", "px-2.5", "text-[13px]"]));
    click(chip);
    expect(container.querySelector("[data-goal-chip]")).toBeNull();
  });
});

describe("the composer after Set me up", () => {
  it("asks for the job and shows a chip to stop it while the conversation waits, and neither once it does not", () => {
    render({ bot: { ...bot, tasks: [{ threadId: bot.threadId, title: "New thread", createdAt: 1, setupRequest: { at: 2 } }] } });
    expect(container.querySelector("textarea")!.getAttribute("placeholder")).toBe("Tell Atlas what you'd like help with");
    expect(container.querySelector("[data-setup-request]")?.textContent).toContain("Atlas is ready to be set up");
    expect(container.querySelector(`[aria-label="Stop setting up Atlas"]`)).not.toBeNull();
    render({ bot: { ...bot, tasks: [{ threadId: bot.threadId, title: "New thread", createdAt: 1 }] } });
    expect(container.querySelector("textarea")!.getAttribute("placeholder")).toBe("Message Atlas");
    expect(container.querySelector("[data-setup-request]")).toBeNull();
  });
});

describe("the Simple composer's enlarged field", () => {
  const long = "a".repeat(25) + "\nb";
  const escape = (target: Element) => flushSync(() => target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  const expanded = () => container.querySelector("[data-composer-expand]")?.getAttribute("aria-pressed") === "true";

  it("folds back on one Escape and keeps the reply, which the next Escape cancels", () => {
    const onClearReply = vi.fn();
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: long, attachments: [] });
    render({ bot, replyTo: { id: "m1", role: "bot", kind: "text", text: "Earlier answer", at: 1 }, onClearReply });
    click(container.querySelector("[data-composer-expand]"));
    expect(expanded()).toBe(true);
    const field = container.querySelector("textarea")!;
    field.focus();
    escape(field);
    expect(expanded()).toBe(false);
    expect(onClearReply).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    escape(field);
    expect(onClearReply).toHaveBeenCalledOnce();
  });

  it("stops a running dictation on Escape and stays enlarged until the next one", () => {
    dictation.ready = true;
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: long, attachments: [] });
    render({ bot });
    click(container.querySelector("[data-composer-expand]"));
    dictation.recording = true;
    render({ bot });
    const field = container.querySelector("textarea")!;
    escape(field);
    expect(dictation.stop).toHaveBeenCalledOnce();
    expect(expanded()).toBe(true);
    dictation.recording = false;
    render({ bot });
    escape(field);
    expect(expanded()).toBe(false);
    expect(dictation.stop).toHaveBeenCalledOnce();
  });

  it("stays enlarged on the Escape that dismisses an input method's candidates", () => {
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: long, attachments: [] });
    render({ bot });
    click(container.querySelector("[data-composer-expand]"));
    const field = container.querySelector("textarea")!;
    for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
      flushSync(() => field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...composing })));
      expect(expanded(), JSON.stringify(composing)).toBe(true);
    }
    escape(field);
    expect(expanded()).toBe(false);
  });

  it("lets Escape close an open + menu first and stays enlarged", () => {
    restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: long, attachments: [] });
    render({ bot });
    click(container.querySelector("[data-composer-expand]"));
    openPlus();
    escape(menu()!.querySelector("[role='menuitem']")!);
    expect(plus()?.getAttribute("aria-expanded")).toBe("false");
    expect(expanded()).toBe(true);
  });
});

describe("Advanced mode's + menu", () => {
  it("keeps its one Attach files row, without glass or plates", () => {
    fixture.advanced = true;
    render({ bot });
    click(plus());
    const keys = [...document.body.querySelectorAll("[data-menu-key]")].map((row) => row.getAttribute("data-menu-key"));
    expect(keys[0]).toBe("attach");
    expect(keys.some((key) => key?.startsWith("attach:"))).toBe(false);
    expect(document.body.querySelector("[data-attach-plate]")).toBeNull();
    expect(document.body.querySelector(".composer-glass-menu")).toBeNull();
  });
});

describe("the Simple composer in a group chat", () => {
  it("offers Finish together in the + menu and keeps its chip in view while it is on", () => {
    render({ group: room, members: [bot, peer] });
    expect(container.querySelector("[data-goal-chip]")).toBeNull();
    expect(container.querySelector("textarea")!.getAttribute("placeholder")).toBe("Message Launch planning");
    expect(fixture.groupCall).toMatchObject({ group: { id: "room" }, placement: "composer", fill: "var(--color-ink)", ink: "var(--color-app)" });
    restoreComposerDraft(`group:${room.id}:${room.threadId}`, { text: "hello room", attachments: [] });
    render({ group: room, members: [bot, peer] });
    expectBotAccent(sendButton());
    restoreComposerDraft(`group:${room.id}:${room.threadId}`, { text: "", attachments: [] });
    render({ group: room, members: [bot, peer] });
    openPlus();
    expect([...menu()!.querySelectorAll("[data-menu-key]")].map((row) => row.getAttribute("data-menu-key"))).toEqual(["attach:media", "attach:file", "goal", "teach"]);
    click(item("goal"));
    const chip = container.querySelector("[data-goal-chip]");
    expect(chip?.getAttribute("aria-label")).toBe("Turn off Finish together");
    expect(container.querySelector("textarea")!.getAttribute("placeholder")).toContain("finish together");
    openPlus();
    expect(item("goal")!.querySelector(".lucide-check")).not.toBeNull();
    click(chip);
    expect(container.querySelector("[data-goal-chip]")).toBeNull();
  });

  it("keeps the room's @ hint only when the room answers to mentions", () => {
    render({ group: { ...room, defaultResponder: { kind: "mentions" } }, members: [bot, peer] });
    expect(container.querySelector("textarea")!.getAttribute("placeholder")).toBe("Message Launch planning (@ to bring a bot in)");
  });
});

describe("the Simple composer beside Advanced", () => {
  it("keeps Advanced's footer and its quiet + out of the pill, and the call button's own mode menu", () => {
    render({ bot });
    expect(container.querySelector("[data-composer-tools]")).toBeNull();
    expect(container.querySelector(".mention-editor")!.className.split(" ")).not.toContain("basis-full");
    expect(fixture.call?.modeMenu).toBe(true);
  });

  it("puts a message of more than one line above its buttons, with an expand button that enlarges the field", () => {
    render({ bot });
    expect(container.querySelector("[data-composer-expand]")).toBeNull();
    const field = container.querySelector("textarea")!;
    const type = (value: string) => flushSync(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    type("a".repeat(25) + "\nb");
    expect(container.querySelector(".mention-editor")!.className.split(" ")).toEqual(expect.arrayContaining(["order-first", "basis-full"]));
    expect(container.querySelector("[data-composer-row]")!.className.split(" ")).toContain("flex-wrap");
    expect(container.querySelector("[data-composer-actions]")!.className.split(" ")).toContain("ms-auto");
    const expand = container.querySelector<HTMLButtonElement>("[data-composer-expand]")!;
    expect(expand.getAttribute("aria-label")).toBe("Expand");
    click(expand);
    expect(container.querySelector("[data-composer-expand]")!.getAttribute("aria-label")).toBe("Collapse");
    expect(field.className.split(" ")).toContain("min-h-[min(40vh,20rem)]");
    flushSync(() => field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(container.querySelector("[data-composer-expand]")!.getAttribute("aria-label")).toBe("Expand");
    click(container.querySelector("[data-composer-expand]"));
    type("");
    expect(container.querySelector("[data-composer-expand]")).toBeNull();
    expect(field.className.split(" ")).not.toContain("min-h-[min(40vh,20rem)]");
    expect(container.querySelector("[data-composer-row]")!.className).not.toContain("flex-wrap");
  });
});

it.each([false, true])("keeps Call for a shared viewer without Stop permission (waiting for teammates: %s)", waiting => {
  fixture.admin = false;
  fixture.config = { team: true };
  const shared: Bot = { ...bot, tasks: [{ threadId: bot.threadId, title: "Shared", createdAt: 1, busy: !waiting, waitingForTeammates: waiting, askedBy: { id: "other-person", name: "Other person" } }] };
  restoreComposerDraft(`bot:${bot.id}:${bot.threadId}`, { text: "Follow-up from another viewer", attachments: [] });
  render({ bot: shared });
  expect(container.querySelector('[aria-label="Stop this turn"]')).toBeNull();
  expect(fixture.call).toMatchObject({ bot: { id: "atlas" }, placement: "composer" });
});

it("a My Cloud bot open in place has no call here, and a file dropped on it says where files go instead of uploading", async () => {
  const placed: Bot = { ...bot, id: "cloud:atlas", threadId: "cloud:atlas-thread" };
  restoreComposerDraft(`bot:${placed.id}:${placed.threadId}`, { text: "", attachments: [] });
  const uploads = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", uploads);
  render({ bot: placed });
  expect(fixture.call).toBeNull();
  const field = container.querySelector("textarea")!;
  const file = new File(["png"], "flat.png", { type: "image/png" });
  const paste = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(paste, "clipboardData", { value: { files: [file], items: [{ kind: "file", type: "image/png", getAsFile: () => file }], types: ["Files"], getData: () => "" } });
  flushSync(() => field.dispatchEvent(paste));
  await vi.waitFor(() => expect(container.textContent).toContain("To send files to a My Cloud bot, open it on My Cloud's page"));
  expect(uploads).not.toHaveBeenCalled();
});

it("a file picked for a My Cloud bot open in place says where files go and is never uploaded here", async () => {
  const placed: Bot = { ...bot, id: "cloud:atlas", threadId: "cloud:atlas-thread" };
  restoreComposerDraft(`bot:${placed.id}:${placed.threadId}`, { text: "", attachments: [] });
  const uploads = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", uploads);
  render({ bot: placed });
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { configurable: true, value: [new File(["%PDF"], "lease.pdf", { type: "application/pdf" })] });
  flushSync(() => input.dispatchEvent(new Event("change", { bubbles: true })));
  await vi.waitFor(() => expect(container.textContent).toContain("To send files to a My Cloud bot, open it on My Cloud's page"));
  expect(uploads).not.toHaveBeenCalled();
});
