// @vitest-environment happy-dom
// Every way out of a bot panel that holds an unsaved skill, each taken for real: the store's reducer runs the action,
// the chat header's pill, the phone's back and the panel link are the app's own, and the draft is the real one.
import { act, createElement as h, Fragment, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Action, AppState, Bot } from "@/state/store";

const harness = vi.hoisted(() => ({
  state: null as unknown,
  dispatch: (() => {}) as (action: never) => void,
  api: (() => Promise.resolve({})) as (...args: unknown[]) => Promise<unknown>,
}));
vi.mock("@/state/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store")>(),
  useStore: () => ({ state: harness.state, dispatch: harness.dispatch, flushBotPatches: () => Promise.resolve(null) }),
}));
vi.mock("@/state/team-people", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/team-people")>(),
  useTeamPeople: () => null,
}));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => false, readAdvancedMode: () => false, setAdvancedMode: vi.fn() }));
vi.mock("../DesktopCapabilities", async (importOriginal) => ({
  ...await importOriginal<typeof import("../DesktopCapabilities")>(),
  useCaptionChrome: () => ({ dragProps: {}, padClass: "" }),
}));
vi.mock("../Avatar", () => ({ BotAvatar: () => null, MausAvatar: () => null }));
vi.mock("../AvatarImageGenerator", () => ({ AvatarImageGenerator: () => null }));
vi.mock("@/lib/use-organization-branding", () => ({ useOrganizationBranding: () => null }));
vi.mock("./DetailsTab", () => ({ DetailsTab: () => h("div", { "data-stub-details": true }) }));
vi.mock("./LibraryTab", () => ({ LibraryTab: () => null }));
vi.mock("../bot-settings/BotEditorContext", () => ({ useBotEditor: () => ({ request: (...args: unknown[]) => harness.api(...args) }) }));
vi.mock("../bot-settings/SkillsSection", async (importOriginal) => ({
  ...await importOriginal<typeof import("../bot-settings/SkillsSection")>(),
  useManagedSkills: () => ({ skills: [] }),
}));
vi.mock("./pages", async () => {
  const { NewSkillPage } = await import("./profile-pages");
  return {
    PageBody: ({ page, onBack, ...context }: { page: string; onBack: () => void; bot: Bot; derived: never }) =>
      page === "newSkill" ? h(NewSkillPage, { ...context, onBack }) : h("div", { "data-stub-page": page }),
    pageSurfaceCls: "",
  };
});

const { initialState, reducer } = await import("@/state/store");
const { askingBeforeBotPanelLeaves, takesBotPanelAway } = await import("@/lib/bot-panel-exit");
const { usePhoneBack } = await import("@/hooks/use-phone-back");
const { BotPanel } = await import("./PanelShell");
const { openBotSettings } = await import("./panel-link");
const { dropSkillDraft, keptSkillDraft } = await import("./profile-pages");
const { ChatHeadPill } = await import("../ChatHeadPill");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const scout: Bot = {
  id: "scout", threadId: "thread-scout", name: "Scout", title: "", description: "", soul: "",
  notifications: true, color: "green", unread: false, messages: [],
  modelSelection: { instanceId: "claude", model: "claude-opus-5-5" },
};
const atlas: Bot = { ...scout, id: "atlas", threadId: "thread-atlas", name: "Atlas" };
const derived = { activeState: "idle", patch: vi.fn() } as never;

const state = () => harness.state as AppState;
const watchers = new Set<() => void>();
const apply = (action: Action) => {
  harness.state = reducer(state(), action);
  for (const watcher of watchers) watcher();
};
const dispatch = askingBeforeBotPanelLeaves(apply, (action) => takesBotPanelAway(state(), reducer(state(), action)));
harness.dispatch = dispatch as never;
const subscribe = (watcher: () => void) => {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
};

/** The parts of the app around the panel that can take it away. */
function App() {
  const shown = useSyncExternalStore(subscribe, state);
  const bot = shown.bots.find((candidate) => candidate.id === shown.selectedId) ?? scout;
  usePhoneBack(true, shown.settingsOpen ? 1 : 0, () => dispatch({ type: "toggleSettings", open: false }));
  const linkedSection = shown.botSettingsExpandAccordion && !shown.botSettingsExpandRemembered ? shown.botSettingsSection : null;
  return h(Fragment, null,
    h(ChatHeadPill, { bot, avatar: { state: "idle" }, privacy: null, onToggle: () => dispatch({ type: "toggleSettings", open: !state().settingsOpen }) }),
    h("button", { type: "button", "data-sidebar-bot": "atlas", onClick: () => dispatch({ type: "select", id: "atlas" }) }),
    h("button", { type: "button", "data-sidebar-apps": true, onClick: () => dispatch({ type: "togglePlugins", open: true }) }),
    shown.settingsOpen && h("aside", { id: "bot-panel", role: "dialog" },
      h(BotPanel, { key: bot.id, bot, derived, linkedSection, onClose: () => dispatch({ type: "toggleSettings", open: false }) })));
}

let host: HTMLDivElement;
let root: Root;
let above = 0;
let entries: unknown[] = [null];
const pressBack = async () => {
  above = Math.max(0, above - 1);
  await act(async () => { window.dispatchEvent(new PopStateEvent("popstate", { state: entries[above] ?? null })); });
};

const settle = async () => {
  await act(async () => { for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0)); });
};
const click = async (element: Element | null | undefined) => {
  if (!element) throw new Error("nothing to click");
  await act(async () => { (element as HTMLElement).click(); });
  await settle();
};
const type = async (selector: string, value: string) => {
  const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
  if (!field) throw new Error(`no ${selector}`);
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
  await act(async () => { field.dispatchEvent(new Event("input", { bubbles: true })); });
};
const page = () => host.querySelector("[data-panel-page-view]")?.getAttribute("data-panel-page-view") ?? null;
const panel = () => host.querySelector("#bot-panel");
const alert = () => document.querySelector('[role="alertdialog"]');
const choose = (label: string) => click([...alert()!.querySelectorAll("button")].find((button) => button.textContent === label));
const typedName = () => host.querySelector<HTMLInputElement>("[data-new-skill-name]")?.value;

const writeSkill = async () => {
  await act(async () => { openBotSettings(dispatch, "skills", { page: "newSkill" }); });
  await settle();
  expect(page()).toBe("newSkill");
  await type("[data-new-skill-name]", "Weekly report");
};

beforeEach(async () => {
  above = 0;
  entries = [null];
  harness.api = () => Promise.resolve({});
  harness.state = { ...initialState, bots: [scout, atlas], selectedId: "scout" };
  dropSkillDraft("scout");
  document.documentElement.dataset.reducedMotion = "true";
  vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
  vi.spyOn(window.history, "state", "get").mockImplementation(() => entries[above] ?? null);
  vi.spyOn(window.history, "replaceState").mockImplementation((next: unknown) => { entries[above] = next; });
  vi.spyOn(window.history, "pushState").mockImplementation((next: unknown) => {
    above += 1;
    entries = [...entries.slice(0, above), next];
  });
  vi.spyOn(window.history, "go").mockImplementation((delta = 0) => {
    above = Math.max(0, above + delta);
    queueMicrotask(() => window.dispatchEvent(new PopStateEvent("popstate", { state: entries[above] ?? null })));
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(h(App)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  openBotSettings(vi.fn(), "overview");
});

describe("a bot panel holding an unsaved skill", () => {
  it.each([
    ["the chat header's pill", () => click(host.querySelector("[data-chathead-pill]")), () => state().settingsOpen === false && panel() === null],
    ["a page opened over the chat from outside the panel", () => click(host.querySelector("[data-sidebar-apps]")), () => state().pluginsOpen && panel() === null],
    ["another bot picked in the sidebar", () => click(host.querySelector("[data-sidebar-bot]")), () => state().selectedId === "atlas" && typedName() !== "Weekly report"],
    ["the phone's back", () => pressBack(), () => state().settingsOpen === false && panel() === null],
  ] as const)("asks before %s takes it away, stays on Keep editing, and goes on Discard", async (_exit, leave, left) => {
    await writeSkill();
    expect(above).toBe(1);

    await leave();
    await settle();
    expect(alert()!.querySelector("h2")!.textContent).toBe("Discard changes?");
    expect(document.activeElement?.textContent).toBe("Keep editing");
    expect(left()).toBe(false);
    expect(state()).toMatchObject({ settingsOpen: true, selectedId: "scout" });
    expect(above).toBe(1);

    await choose("Keep editing");
    expect(alert()).toBeNull();
    expect(typedName()).toBe("Weekly report");
    expect(keptSkillDraft("scout")).toEqual({ name: "Weekly report", instructions: "" });

    await leave();
    await settle();
    await choose("Discard");
    expect(alert()).toBeNull();
    expect(left()).toBe(true);
    expect(keptSkillDraft("scout")).toBeUndefined();
  });

  it("asks before a link to another page of the panel moves it there", async () => {
    await writeSkill();
    const follow = async () => {
      await act(async () => { openBotSettings(dispatch, "access", { page: "apps" }); });
      await settle();
    };
    await follow();
    expect(alert()!.querySelector("h2")!.textContent).toBe("Discard changes?");
    expect(page()).toBe("newSkill");
    await choose("Keep editing");
    expect(typedName()).toBe("Weekly report");

    await follow();
    await choose("Discard");
    expect(page()).toBe("apps");
    expect(keptSkillDraft("scout")).toBeUndefined();
  });

  it("lets every exit through at once when nothing is typed", async () => {
    await act(async () => { openBotSettings(dispatch, "skills", { page: "newSkill" }); });
    await settle();
    await click(host.querySelector("[data-chathead-pill]"));
    expect(alert()).toBeNull();
    expect(panel()).toBeNull();
  });

  it("does not ask while the skill is being saved, and the save that lands is kept as saved", async () => {
    let land!: () => void;
    harness.api = () => new Promise((resolve) => { land = () => resolve({}); });
    await writeSkill();
    await type("[data-new-skill-instructions]", "Sum up the week");
    await click(host.querySelector('[data-panel-action="save-skill"]'));
    await click(host.querySelector("[data-chathead-pill]"));
    expect(alert()).toBeNull();
    expect(panel()).toBeNull();
    expect(keptSkillDraft("scout")).toEqual({ name: "Weekly report", instructions: "Sum up the week" });
    await act(async () => { land(); });
    expect(keptSkillDraft("scout")).toBeUndefined();
  });

  it("opens on the draft again when the panel went without the person leaving it", async () => {
    await writeSkill();
    await act(async () => { apply({ type: "toggleSettings", open: false }); });
    expect(panel()).toBeNull();
    expect(alert()).toBeNull();
    await click(host.querySelector("[data-chathead-pill]"));
    expect(page()).toBe("newSkill");
    expect(typedName()).toBe("Weekly report");
    expect(host.querySelector("[data-panel-back]")!.getAttribute("aria-label")).toBe("Back to Skills");
  });
});
