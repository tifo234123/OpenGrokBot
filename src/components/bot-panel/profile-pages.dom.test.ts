// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({
  api: vi.fn(),
  dispatch: vi.fn(),
  connect: vi.fn(),
  slackUrl: null as string | null,
  skills: [] as { name: string }[],
  live: { provider: "openai" } as { provider: string },
}));
vi.mock("@/state/store-select", () => ({
  useStoreDispatch: () => fixture.dispatch,
  useStoreSelector: (select: (state: unknown) => unknown) => select({ config: { live: fixture.live } }),
}));
vi.mock("../bot-settings/BotEditorContext", () => ({ useBotEditor: () => ({ request: fixture.api }) }));
vi.mock("../bot-settings/SkillsSection", () => ({ useManagedSkills: () => ({ skills: fixture.skills }) }));
vi.mock("../bot-settings/useSlackManagement", () => ({ useSlackManagementUrl: () => fixture.slackUrl }));
vi.mock("../AppGrantPrompt", () => ({ connectAppFromBot: (...args: unknown[]) => fixture.connect(...args) }));
vi.mock("../Avatar", () => ({ BotAvatar: () => null }));
vi.mock("../ServiceIcon", () => ({ ServiceIcon: () => createElement("span", { "data-stub-icon": true }) }));
vi.mock("../BotLiveVoiceSelect", () => ({ BotLiveVoiceSelect: () => createElement("div", { "data-stub-voice": true }) }));
vi.mock("../VoicePlaybackRateSetting", () => ({ VoicePlaybackRateSetting: () => createElement("div", { "data-stub-speed": true }) }));
vi.mock("../VoiceHearingSetting", () => ({ VoiceHearingSetting: () => createElement("div", { "data-stub-hearing": true }) }));
vi.mock("./AvatarEditorCard", () => ({ AvatarEditorCard: (props: { inline?: boolean }) => createElement("div", { "data-stub-avatar-editor": String(props.inline) }) }));

const { AddSkillMenu, EditBotPage, NewSkillPage, SlackPage, dropSkillDraft, keptSkillDraft, skillSlug, typedSkillName } = await import("./profile-pages");
const { UnsavedChangesProvider } = await import("./leave-guard");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bot = { id: "scout", threadId: "t1", name: "Scout", color: "green", messages: [], modelSelection: { instanceId: "x", model: "x" } } as unknown as Bot;
const patch = vi.fn();
const derived = { activeState: "idle", patch } as never;
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  fixture.api.mockReset().mockResolvedValue({});
  fixture.dispatch.mockReset();
  fixture.connect.mockReset();
  fixture.slackUrl = null;
  fixture.skills = [];
  fixture.live = { provider: "openai" };
  patch.mockReset();
  dropSkillDraft("scout");
  document.documentElement.dataset.reducedMotion = "true";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const render = async (element: ReturnType<typeof createElement>) => {
  await act(async () => root.render(element));
};
const q = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T & HTMLElement>(selector);
const click = async (element: Element | null) => {
  if (!element) throw new Error("nothing to click");
  await act(async () => { (element as HTMLElement).click(); });
};
const type = async (element: HTMLInputElement | HTMLTextAreaElement | null, value: string) => {
  if (!element) throw new Error("nothing to type in");
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, value);
  await act(async () => { element.dispatchEvent(new Event("input", { bubbles: true })); });
};
const press = async (element: Element | null, key: string) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  await act(async () => { element!.dispatchEvent(event); });
  return event;
};

describe("EditBotPage", () => {
  it("renames on Enter, reverts on Escape, opens the avatar from the badge and the row, and holds the call settings", async () => {
    const onOpen = vi.fn();
    await render(createElement(EditBotPage, { bot, derived, onOpen }));
    const name = q<HTMLInputElement>("[data-panel-edit-name]")!;
    expect(name.value).toBe("Scout");
    await type(name, "Atlas");
    await press(name, "Enter");
    expect(patch).toHaveBeenCalledWith({ name: "Atlas" });

    await type(name, "Other");
    const escape = await press(name, "Escape");
    expect(escape.defaultPrevented).toBe(true);
    expect(name.value).toBe("Scout");
    expect(patch).toHaveBeenCalledOnce();

    await click(q("[data-panel-edit-avatar]"));
    await click(q('[data-panel-page="avatar"]'));
    expect(onOpen.mock.calls).toEqual([["avatar"], ["avatar"]]);
    expect([q("[data-stub-voice]"), q("[data-stub-speed]"), q("[data-stub-hearing]")].every(Boolean)).toBe(true);
  });

  it("leaves the voice pick out when the call provider brings its own voices", async () => {
    fixture.live = { provider: "elevenlabs" };
    await render(createElement(EditBotPage, { bot, derived, onOpen: vi.fn() }));
    expect(q("[data-stub-voice]")).toBeNull();
    expect(q("[data-stub-speed]")).not.toBeNull();
  });
});

describe("SlackPage", () => {
  it("opens the Slack app's page and waits, reopens it, and Cancel goes back to the start", async () => {
    fixture.slackUrl = "https://slack.example/apps/A1";
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await render(createElement(SlackPage, { bot, derived }));
    expect(q("[data-panel-slack]")!.getAttribute("data-panel-slack")).toBe("start");
    expect(q("h4")!.textContent).toBe("Bring Scout to Slack");
    await click(q('[data-panel-action="slack-connect"]'));
    expect(open).toHaveBeenCalledWith("https://slack.example/apps/A1", "_blank", "noopener,noreferrer");
    expect(q("[data-panel-slack]")!.getAttribute("data-panel-slack")).toBe("waiting");
    expect(q('[role="status"]')).not.toBeNull();
    await click(q('[data-panel-action="slack-reopen"]'));
    expect(open).toHaveBeenCalledTimes(2);
    await click(q('[data-panel-action="slack-cancel"]'));
    expect(q("[data-panel-slack]")!.getAttribute("data-panel-slack")).toBe("start");
  });

  it("hands over to connecting an app when there is no Slack app to open yet", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await render(createElement(SlackPage, { bot, derived }));
    await click(q('[data-panel-action="slack-connect"]'));
    expect(fixture.connect).toHaveBeenCalledWith(fixture.dispatch, "scout");
    expect(open).not.toHaveBeenCalled();
    expect(q("[data-panel-slack]")!.getAttribute("data-panel-slack")).toBe("start");
  });
});

describe("NewSkillPage", () => {
  const draw = async (report = vi.fn(), onBack = vi.fn()) => {
    await render(createElement(UnsavedChangesProvider, { value: report }, createElement(NewSkillPage, { bot, derived, onBack })));
    return { report, onBack };
  };

  it("turns a typed name into its command", () => {
    expect(skillSlug("  Weekly Report! ")).toBe("weekly-report");
    expect(skillSlug("Café notes")).toBe("cafe-notes");
  });

  it("keeps Add skill off until both fields are filled, saves the skill and goes back", async () => {
    const { report, onBack } = await draw();
    const add = q<HTMLButtonElement>('[data-panel-action="save-skill"]')!;
    expect(add.disabled).toBe(true);
    await type(q<HTMLInputElement>("[data-new-skill-name]"), "Weekly report");
    expect(q("#new-skill-name-hint")!.textContent).toBe("Runs as /weekly-report");
    expect(add.disabled).toBe(true);
    expect(report).toHaveBeenLastCalledWith(true);
    expect(keptSkillDraft("scout")).toEqual({ name: "Weekly report", instructions: "" });
    await type(q<HTMLTextAreaElement>("[data-new-skill-instructions]"), "Sum up the week");
    expect(add.disabled).toBe(false);

    await act(async () => { q("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(fixture.api).toHaveBeenCalledOnce();
    const [path, init] = fixture.api.mock.calls[0] as [string, { method: string; body: string }];
    expect(path).toBe("/api/bots/scout/skill-template");
    expect(init.method).toBe("POST");
    const sent = JSON.parse(init.body) as { name: string; text: string; enabled: boolean };
    expect(sent.name).toBe("weekly-report");
    expect(sent.enabled).toBe(true);
    expect(sent.text).toContain("Sum up the week");
    expect(onBack).toHaveBeenCalledOnce();
    expect(report).toHaveBeenLastCalledWith(false);
    expect(keptSkillDraft("scout")).toBeUndefined();
  });

  it("heads the editor with a tile, New skill and what skills are for", async () => {
    await draw();
    const intro = q("[data-new-skill-intro]")!;
    expect(intro.querySelector('span[aria-hidden="true"] svg')).not.toBeNull();
    expect(intro.querySelector("h4")!.textContent).toBe("New skill");
    expect(intro.querySelector("p")!.textContent).toBe("Skills teach Scout how to handle tasks you repeat");
    expect(intro.compareDocumentPosition(q("[data-new-skill-name]")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("says why a save failed, stays on the page with the draft, and saves on the next try", async () => {
    fixture.api.mockReset().mockRejectedValueOnce(new Error("The skill could not be stored")).mockResolvedValue({});
    const { report, onBack } = await draw();
    await type(q<HTMLInputElement>("[data-new-skill-name]"), "Weekly report");
    await type(q<HTMLTextAreaElement>("[data-new-skill-instructions]"), "Sum up the week");
    const submit = () => act(async () => { q("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await submit();
    expect(q('[role="alert"]')!.textContent).toBe("The skill could not be stored");
    expect(onBack).not.toHaveBeenCalled();
    expect(report).toHaveBeenLastCalledWith(true);
    expect(keptSkillDraft("scout")).toEqual({ name: "Weekly report", instructions: "Sum up the week" });
    const add = q<HTMLButtonElement>('[data-panel-action="save-skill"]')!;
    expect(add.disabled).toBe(false);
    expect(add.textContent).toBe("Add skill");

    await submit();
    expect(fixture.api).toHaveBeenCalledTimes(2);
    expect(q('[role="alert"]')).toBeNull();
    expect(onBack).toHaveBeenCalledOnce();
    expect(keptSkillDraft("scout")).toBeUndefined();
  });

  it("holds no unsaved edits while the save is on its way", async () => {
    let land!: () => void;
    fixture.api.mockReset().mockReturnValue(new Promise((resolve) => { land = () => resolve({}); }));
    const { report, onBack } = await draw();
    await type(q<HTMLInputElement>("[data-new-skill-name]"), "Weekly report");
    await type(q<HTMLTextAreaElement>("[data-new-skill-instructions]"), "Sum up the week");
    expect(report).toHaveBeenLastCalledWith(true);
    await act(async () => { q("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(report).toHaveBeenLastCalledWith(false);
    expect(q<HTMLButtonElement>('[data-panel-action="save-skill"]')!.textContent).toBe("Saving…");
    expect(onBack).not.toHaveBeenCalled();
    await act(async () => { land(); });
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("reads the typed name of a skill written here back from what it stored, and of no other skill", () => {
    const written = { name: "weekly-report", description: "Weekly report", source: "written:bot settings" };
    expect(typedSkillName(written)).toBe("Weekly report");
    expect(typedSkillName({ ...written, description: "Sums up the week every Friday" })).toBeNull();
    expect(typedSkillName({ ...written, description: "weekly-report" })).toBeNull();
    expect(typedSkillName({ ...written, source: "https://example.test/skills/weekly-report" })).toBeNull();
  });

  it("says when the name is taken and keeps Add skill off", async () => {
    fixture.skills = [{ name: "weekly-report" }];
    await draw();
    await type(q<HTMLInputElement>("[data-new-skill-name]"), "Weekly report");
    await type(q<HTMLTextAreaElement>("[data-new-skill-instructions]"), "Sum up the week");
    expect(q<HTMLButtonElement>('[data-panel-action="save-skill"]')!.disabled).toBe(true);
    expect(q("#new-skill-name-hint")!.className).toContain("text-warning");
  });

  it("opens with a kept draft and forgets it once both fields are cleared", async () => {
    await draw();
    await type(q<HTMLInputElement>("[data-new-skill-name]"), "Triage");
    act(() => root.unmount());
    root = createRoot(host);
    await draw();
    expect(q<HTMLInputElement>("[data-new-skill-name]")!.value).toBe("Triage");
    await type(q<HTMLInputElement>("[data-new-skill-name]"), "");
    expect(keptSkillDraft("scout")).toBeUndefined();
  });
});

describe("AddSkillMenu", () => {
  it("moves focus to its first row on open, between rows with the arrows, Home and End, and back to the button on Escape", async () => {
    const pool = [{ name: "triage", description: "" }, { name: "recap", description: "" }];
    await render(createElement(AddSkillMenu, { pool, working: false, onWrite: vi.fn(), onAdd: vi.fn() }));
    const button = q('[data-panel-action="add-skill"]')!;
    const focused = () => document.activeElement?.getAttribute("data-add-skill");
    await click(button);
    expect(focused()).toBe("write");
    const keys = [["ArrowDown", "triage"], ["ArrowDown", "recap"], ["ArrowDown", "write"], ["ArrowUp", "recap"], ["Home", "write"], ["End", "recap"]] as const;
    for (const [key, lands] of keys) {
      const event = await press(document.activeElement, key);
      expect(event.defaultPrevented, key).toBe(true);
      expect(focused(), key).toBe(lands);
    }
    await press(document.activeElement, "Escape");
    expect(q('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("skips a row that cannot be picked, and Tab closes the menu and moves on", async () => {
    await render(createElement(AddSkillMenu, { pool: [], working: false, onWrite: vi.fn(), onAdd: vi.fn() }));
    await click(q('[data-panel-action="add-skill"]'));
    expect(document.activeElement?.getAttribute("data-add-skill")).toBe("write");
    await press(document.activeElement, "ArrowDown");
    expect(document.activeElement?.getAttribute("data-add-skill")).toBe("write");
    const tab = await press(document.activeElement, "Tab");
    expect(tab.defaultPrevented).toBe(false);
    expect(q('[role="menu"]')).toBeNull();
  });

  it("offers writing a new skill, and a disabled row for your own skills while there are none", async () => {
    const onWrite = vi.fn();
    await render(createElement(AddSkillMenu, { pool: [], working: false, onWrite, onAdd: vi.fn(), pill: true }));
    const button = q('[data-panel-action="add-skill"]')!;
    expect(button.textContent).toBe("Add skill");
    await click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const yours = q<HTMLButtonElement>('[data-add-skill="from-yours"]')!;
    expect(yours.disabled).toBe(true);
    expect(yours.textContent).toContain("You have no skills to add yet");
    await click(q('[data-add-skill="write"]'));
    expect(onWrite).toHaveBeenCalledOnce();
    expect(q('[role="menu"]')).toBeNull();
  });

  it("lists your skills to add, and Escape closes the menu without reaching the panel", async () => {
    const onAdd = vi.fn();
    const outer = vi.fn();
    await render(createElement("div", { onKeyDown: outer },
      createElement(AddSkillMenu, { pool: [{ name: "triage", description: "Sorts mail" }], working: false, onWrite: vi.fn(), onAdd })));
    await click(q('[data-panel-action="add-skill"]'));
    expect(q('[data-add-skill="from-yours"]')).toBeNull();
    const escape = await press(q('[data-add-skill="triage"]'), "Escape");
    expect(escape.defaultPrevented).toBe(true);
    expect(outer).not.toHaveBeenCalled();
    expect(q('[role="menu"]')).toBeNull();
    await click(q('[data-panel-action="add-skill"]'));
    await click(q('[data-add-skill="triage"]'));
    expect(onAdd).toHaveBeenCalledWith("triage");
  });
});
