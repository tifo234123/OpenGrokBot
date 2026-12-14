// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import type { Action, Bot } from "@/state/store";
import type { TeamPeople } from "@/state/team-people";

type FixtureBot = { color: string; id?: string; threadId?: string; mainThreadId?: string; tasks?: unknown[] };
const fixture = vi.hoisted(() => ({ team: null as TeamPeople | null, dispatch: vi.fn(), state: { config: null as { team?: { name: string } } | null, bots: [{ color: "green" }] as FixtureBot[] } }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/state/thread-navigation", async (importOriginal) => ({ ...await importOriginal<typeof import("@/state/thread-navigation")>(), openBot: vi.fn() }));
vi.mock("@/state/store-select", () => ({ useStoreSelector: <T,>(pick: (state: typeof fixture.state) => T) => pick(fixture.state), useStoreDispatch: () => fixture.dispatch }));
vi.mock("@/state/team-people", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/team-people")>(), currentTeamPeople: () => fixture.team,
}));
const { NewBotNameHost } = await import("../NewBotName");
const { makeNewBot } = await import("@/lib/new-bot");
const { setAdvancedMode } = await import("@/lib/interface-mode");
const { openBot } = await import("@/state/thread-navigation");
const { getDraft } = await import("@/lib/drafts");
const { GENERAL_AGENT_PROMPT } = await import("../../../shared/personality-creator");
const { BOT_LIMIT_CODE } = await import("../../../shared/bot-limit");
const creator = { id: "personality-creator", threadId: "creator-main", mainThreadId: "creator-main", color: "chrome", tasks: [] };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function server() {
  const calls: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push({ method, path, body });
    if (path === "/api/bot-defaults") return { defaults: { profile: {}, memory: {}, skills: [], routines: [] }, modelSelection: { instanceId: "claude", model: "sonnet" }, suggestedName: "Pixel" };
    if (path === "/api/bots" && method === "POST") return { bot: { id: "made", threadId: "made-main", name: body.name, color: "green", messages: [] } as unknown as Bot };
    if (path === "/api/bots/made" && method === "PATCH") return { bot: body };
    return {};
  });
  return { calls, request: request as never };
}

type Request = (path: string, init?: RequestInit) => Promise<unknown>;
/** A server whose create request waits for `finishPost`. */
function slowServer() {
  let finishPost!: () => void;
  const posted = new Promise<void>((resolve) => { finishPost = resolve; });
  const { calls, request } = server();
  const slow = (async (path: string, init?: RequestInit) => {
    if (path === "/api/bots" && init?.method === "POST") await posted;
    return (request as unknown as Request)(path, init);
  }) as never;
  return { calls, request: slow, finishPost };
}
/** A server that refuses the first create request with `refusal`. */
function refusingServer(refusal: Error) {
  const { calls, request } = server();
  let refused = false;
  const flaky = (async (path: string, init?: RequestInit) => {
    if (path === "/api/bots" && init?.method === "POST" && !refused) { refused = true; throw refusal; }
    return (request as unknown as Request)(path, init);
  }) as never;
  return { calls, request: flaky };
}

const sheet = () => document.querySelector<HTMLFormElement>("[data-new-bot-name]");
const create = () => [...sheet()!.querySelectorAll("button")].find((button) => button.type === "submit")!;
async function click(element: Element) { await act(async () => { (element as HTMLElement).click(); }); }
async function wait(ms: number) { await act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); }); }
async function finish(made: Promise<void>) { await act(async () => { await made; }); await wait(260); }
async function type(text: string) {
  const input = sheet()!.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function typeIn(field: HTMLTextAreaElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function ask(request: never, action: Extract<Action, { type: "newBot" }> = { type: "newBot" }) {
  const dispatch = vi.fn<(action: Action) => void>();
  let made!: Promise<void>;
  await act(async () => { made = makeNewBot(action, [], dispatch, false, request); });
  return { made, dispatch };
}

let root: Root;
beforeEach(async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
  setLocale("en");
  setAdvancedMode(false);
  fixture.team = null;
  fixture.dispatch.mockClear();
  vi.mocked(openBot).mockClear();
  fixture.state = { config: null, bots: [{ color: "green" }] };
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root.render(createElement(NewBotNameHost)); });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

describe("Add agent", () => {
  it("needs a name before Create, previews the shape in the colour picked, and makes the bot in that name, shape and colour", async () => {
    const { calls, request } = server();
    const { made } = await ask(request);
    expect(sheet()!.querySelector("h2")!.textContent).toBe("Add agent");
    expect(create().disabled).toBe(true);
    expect(sheet()!.querySelector("[data-add-agent-color][aria-checked='true']")!.getAttribute("data-add-agent-color"), "a colour no bot wears yet").toBe("blue");

    await click(sheet()!.querySelector("[data-add-agent-body='softstar']")!);
    await click(sheet()!.querySelector("[data-add-agent-color='amber']")!);
    const preview = sheet()!.querySelector("[data-add-agent-preview]")!;
    expect(preview.getAttribute("data-add-agent-preview")).toBe("softstar");
    expect(preview.querySelector("[data-morph-body]")!.getAttribute("data-morph-body")).toBe("softstar");
    expect([...preview.querySelectorAll("stop")].map((stop) => stop.getAttribute("stop-color")?.toLowerCase())).toContain("#f0a030");
    expect([...sheet()!.querySelectorAll("[data-add-agent-body] stop")].map((stop) => stop.getAttribute("stop-color")?.toLowerCase()),
      "the whole grid wears the colour").toContain("#f0a030");

    await type("   ");
    expect(create().disabled, "a blank name is no name").toBe(true);
    await type(" Ada ");
    expect(create().disabled).toBe(false);
    await click(create());
    await finish(made);

    expect(sheet()).toBeNull();
    expect(calls.find((call) => call.method === "POST")!.body).toMatchObject({ name: "Ada" });
    expect(calls.find((call) => call.method === "PATCH")!.body).toMatchObject({
      name: "Ada", color: "orange", mascotBody: "softstar", mascotBodyColor: "#f0a030", avatarCrop: "mascot",
    });
  });

  it("asks who can use it only on a team, and Cancel makes nothing", async () => {
    const off = server();
    const { made, dispatch } = await ask(off.request);
    expect(sheet()!.querySelector("[data-new-bot-audience]")).toBeNull();
    await click(sheet()!.querySelector("[aria-label='Close']")!);
    await act(async () => { await made; });
    expect(sheet()).toBeNull();
    expect(off.calls).toEqual([]);
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([{ type: "botCreationPending", on: false }]);

    fixture.team = { people: [], me: null, admin: true, needsYou: [] } as unknown as TeamPeople;
    fixture.state = { config: { team: { name: "Acme" } }, bots: [] };
    const on = server();
    await ask(on.request);
    expect(sheet()!.querySelector("[data-new-bot-audience]")).not.toBeNull();
  });
});

describe("Add agent: the avatar and colour pickers", () => {
  const radios = (group: string) => [...sheet()!.querySelectorAll<HTMLElement>(`[aria-labelledby='${group}'] [role='radio']`)];
  async function press(key: string) {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    await act(async () => { document.activeElement!.dispatchEvent(event); });
    return event;
  }

  it.each(["add-agent-avatar", "add-agent-color"])("makes %s one tab stop whose arrows, Home and End move the choice and the focus", async (group) => {
    await ask(server().request);
    const all = radios(group), last = all.length - 1;
    const checked = () => all.filter((radio) => radio.getAttribute("aria-checked") === "true");
    const at = (index: number) => {
      expect(checked()).toEqual([all[index]]);
      expect(document.activeElement).toBe(all[index]);
      expect(all.filter((radio) => radio.tabIndex === 0)).toEqual([all[index]]);
    };
    const start = all.indexOf(checked()[0]!);
    expect(all.filter((radio) => radio.tabIndex === 0)).toEqual([all[start]]);
    all[start]!.focus();

    expect((await press("ArrowRight")).defaultPrevented).toBe(true);
    at(start + 1);
    await press("End");
    at(last);
    await press("ArrowDown");
    at(0);
    await press("ArrowUp");
    at(last);
    await press("Home");
    at(0);
    await press("ArrowLeft");
    at(last);
    expect((await press("a")).defaultPrevented).toBe(false);
    at(last);
  });

  it("makes the bot in the avatar and colour picked from the keyboard", async () => {
    const { calls, request } = server();
    const { made } = await ask(request);
    radios("add-agent-avatar").find((radio) => radio.getAttribute("aria-checked") === "true")!.focus();
    await press("Home");
    radios("add-agent-color").find((radio) => radio.getAttribute("aria-checked") === "true")!.focus();
    await press("End");
    expect([radios("add-agent-avatar")[0]!.dataset.addAgentBody, radios("add-agent-color").at(-1)!.dataset.addAgentColor]).toEqual(["cursor", "gray"]);
    await type("Ada");
    await click(create());
    await finish(made);
    expect(calls.find((call) => call.method === "PATCH")!.body).toMatchObject({ mascotBody: "cursor", color: "silver", mascotBodyColor: "#808080" });
  });
});

describe("Add agent: the instructions", () => {
  const choose = (id: string) => click(sheet()!.querySelector(`[data-add-agent-prompt='${id}']`)!);
  const patched = (calls: ReturnType<typeof server>["calls"]) => calls.find((call) => call.method === "PATCH")!.body;

  it("starts the new agent on the general starting prompt unless the person picks otherwise", async () => {
    const { calls, request } = server();
    const { made } = await ask(request);
    expect(sheet()!.querySelector("[data-add-agent-prompt][aria-checked='true']")!.getAttribute("data-add-agent-prompt")).toBe("general");
    expect(sheet()!.querySelector("[data-add-agent-prompt='creator']"), "only where there is a Personality Creator").toBeNull();
    await choose("own");
    await typeIn(sheet()!.querySelector<HTMLTextAreaElement>("[data-add-agent-prompt-text]")!, "You plan my trips.");
    await choose("general");
    await type("Ada");
    await click(create());
    await finish(made);
    expect(patched(calls)).toMatchObject({ name: "Ada", soul: GENERAL_AGENT_PROMPT });
  });

  it("saves the person's own instructions, starting from the general prompt, and falls back to it when they empty the box", async () => {
    const own = server();
    const first = await ask(own.request);
    await choose("own");
    const box = sheet()!.querySelector<HTMLTextAreaElement>("[data-add-agent-prompt-text]")!;
    expect(box.value).toBe(GENERAL_AGENT_PROMPT);
    await typeIn(box, "  You plan my trips.  ");
    await type("Atlas");
    await click(create());
    await finish(first.made);
    expect(patched(own.calls)).toMatchObject({ name: "Atlas", soul: "You plan my trips." });

    const emptied = server();
    const second = await ask(emptied.request);
    await choose("own");
    await typeIn(sheet()!.querySelector<HTMLTextAreaElement>("[data-add-agent-prompt-text]")!, "   ");
    await type("Blank");
    await click(create());
    await finish(second.made);
    expect(patched(emptied.calls)).toMatchObject({ name: "Blank", soul: GENERAL_AGENT_PROMPT });
  });

  it("asks the Personality Creator: makes nothing, and opens its chat with the request waiting in the composer", async () => {
    fixture.state = { config: null, bots: [{ color: "green" }, creator] };
    const { calls, request } = server();
    const { made } = await ask(request);
    await choose("creator");
    expect(create().textContent).toBe("Open chat");
    expect(create().disabled, "no name needed to ask").toBe(false);
    await click(sheet()!.querySelector("[data-add-agent-body='droplet']")!);
    await click(sheet()!.querySelector("[data-add-agent-color='amber']")!);
    await type("Ada");
    await click(create());
    await finish(made);
    expect(sheet()).toBeNull();
    expect(calls).toEqual([]);
    expect(vi.mocked(openBot)).toHaveBeenCalledWith(fixture.dispatch, creator, false);
    expect(getDraft(localStorage, "bot:personality-creator:creator-main")).toBe("I'm creating an agent called Ada, with the Droplet look in Amber. Help me write its system prompt.");
  });

  it("opens filled in from a Personality Creator draft, its instructions in the box to edit", async () => {
    const { calls, request } = server();
    const { made } = await ask(request, { type: "newBot", prefill: { name: "Inbox Helper", look: { mascotBody: "bean", color: "teal" }, soul: "You sort my email.", apps: ["gmail"] } });
    expect(sheet()!.querySelector("input")!.value).toBe("Inbox Helper");
    expect(sheet()!.querySelector("[data-add-agent-preview]")!.getAttribute("data-add-agent-preview")).toBe("bean");
    expect(sheet()!.querySelector("[data-add-agent-color][aria-checked='true']")!.getAttribute("data-add-agent-color")).toBe("teal");
    expect(sheet()!.querySelector("[data-add-agent-prompt][aria-checked='true']")!.getAttribute("data-add-agent-prompt")).toBe("own");
    expect(sheet()!.querySelector<HTMLTextAreaElement>("[data-add-agent-prompt-text]")!.value).toBe("You sort my email.");
    await click(create());
    await finish(made);
    expect(patched(calls)).toMatchObject({ name: "Inbox Helper", color: "teal", mascotBody: "bean", soul: "You sort my email." });
  });

  it("rings no swatch for a drafted colour the palette doesn't have, and previews, names and saves that colour", async () => {
    const prefill = { name: "Inbox Helper", look: { mascotBody: "bean" as const, color: "coral" as const }, soul: "You sort my email.", apps: [] };
    const previewStops = () => [...sheet()!.querySelectorAll("[data-add-agent-preview] stop")].map((stop) => stop.getAttribute("stop-color"));
    fixture.state = { config: null, bots: [{ color: "green" }, creator] };
    const asked = await ask(server().request, { type: "newBot", prefill });
    expect(sheet()!.querySelector("[data-add-agent-color][aria-checked='true']")).toBeNull();
    expect(sheet()!.querySelector<HTMLElement>("[data-add-agent-color='mono']")!.tabIndex, "the row is still one tab stop").toBe(0);
    expect(previewStops()).toContain("#e5634e");
    await choose("creator");
    await click(create());
    await finish(asked.made);
    expect(getDraft(localStorage, "bot:personality-creator:creator-main")).toBe("I'm creating an agent called Inbox Helper, with the Bean look in Coral. Help me write its system prompt.");

    const { calls, request } = server();
    const { made } = await ask(request, { type: "newBot", prefill });
    await click(create());
    await finish(made);
    expect(patched(calls)).toMatchObject({ color: "coral", mascotBody: "bean", mascotBodyColor: "#e5634e" });
  });
});

describe("Add agent: the create-bot card", () => {
  const outline = () => sheet()!.querySelector("[data-add-agent-preview] path[data-morph-outline]:not(clipPath path)")!.getAttribute("d");
  const face = () => sheet()!.querySelector("[data-face]")!.getAttribute("data-face");

  it("morphs the preview's one outline from shape to shape, then opens its eyes; a colour makes it smile", async () => {
    vi.useFakeTimers();
    const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    await ask(server().request);
    const start = outline();
    expect(sheet()!.querySelectorAll("[data-add-agent-preview] svg")).toHaveLength(1);
    await click(sheet()!.querySelector("[data-add-agent-body='puff']")!);
    expect(face()).toBe("happy");
    await advance(120);
    const midway = outline();
    expect(midway).not.toBe(start);
    await advance(200);
    const landed = outline();
    expect(landed).not.toBe(midway);
    await advance(500);
    expect(face(), "the eyes open once the new shape has settled").toBe("own");
    expect(outline()).toBe(landed);
    await click(sheet()!.querySelector("[data-add-agent-color='blue']")!);
    expect(face()).toBe("happy");
  });

  it("saves the first swatch as the skin's ink and draws it from the skin, never as a hex", async () => {
    const { calls, request } = server();
    const { made } = await ask(request);
    await click(sheet()!.querySelector("[data-add-agent-color='mono']")!);
    const stops = [...sheet()!.querySelectorAll("[data-add-agent-preview] radialGradient stop")];
    expect(stops.map((stop) => stop.getAttribute("style"))).toEqual([
      expect.stringContaining("var(--color-ink)"), expect.stringContaining("var(--color-ink)"),
    ]);
    expect(stops.map((stop) => stop.getAttribute("stop-color"))).toEqual([null, null]);
    await type("Ada");
    await click(create());
    await finish(made);
    expect(calls.find((call) => call.method === "PATCH")!.body).toMatchObject({ color: "silver", mascotBody: "pebble", mascotBodyColor: "ink" });
  });

  it("folds into its compact layout while the name is typed, and Escape unfolds it before it closes the card", async () => {
    const { made } = await ask(server().request);
    const input = sheet()!.querySelector("input")!;
    expect(document.activeElement).toBe(input);
    expect(sheet()!.hasAttribute("data-compact"), "opening doesn't fold it").toBe(false);
    await type("A");
    expect(sheet()!.hasAttribute("data-compact")).toBe(true);
    expect(sheet()!.querySelector("[aria-labelledby='add-agent-color']")!.closest("[inert]"), "the colours are out of reach").not.toBeNull();
    await act(async () => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(sheet()).not.toBeNull();
    expect(sheet()!.hasAttribute("data-compact")).toBe(false);
    expect(sheet()!.querySelector("[inert]")).toBeNull();
    await act(async () => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(sheet()).toBeNull();
    await act(async () => { await made; });
  });

  it("suggests five bots in Simple mode, and one fills in the name and its job; Advanced shows none", async () => {
    await ask(server().request);
    const picks = [...sheet()!.querySelectorAll<HTMLElement>("[data-suggestion]")];
    expect(picks.map((each) => each.dataset.suggestion)).toEqual(["chief", "briefing", "inbox", "deck", "research"]);
    await click(picks[1]!);
    expect(sheet()!.querySelector("input")!.value).toBe("Daily briefing writer");
    expect(sheet()!.querySelector("textarea")!.value).not.toBe("");
    await click(sheet()!.querySelector("[aria-label='Close']")!);
    await act(async () => { setAdvancedMode(true); });
    await ask(server().request);
    expect(sheet()!.querySelector("[data-suggestion]")).toBeNull();
  });

  it("keeps Tab inside the card, whether or not Create is a stop, and gives focus back to what opened it", async () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    await ask(server().request);
    const tab = async (shiftKey = false) => {
      const event = new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
      await act(async () => { document.activeElement!.dispatchEvent(event); });
      return event.defaultPrevented;
    };
    const close = sheet()!.querySelector<HTMLElement>("[aria-label='Close']")!;
    const lastChoice = [...sheet()!.querySelectorAll<HTMLElement>("[data-suggestion]")].at(-1)!;
    expect(create().disabled).toBe(true);
    await act(async () => { lastChoice.focus(); });
    expect(await tab()).toBe(true);
    expect(document.activeElement).toBe(close);
    expect(await tab(true)).toBe(true);
    expect(document.activeElement).toBe(lastChoice);

    await act(async () => { sheet()!.querySelector("input")!.focus(); });
    await type("A");
    expect(sheet()!.hasAttribute("data-compact")).toBe(true);
    expect(await tab(), "the name is not the last stop").toBe(false);
    await act(async () => { create().focus(); });
    expect(await tab(), "the suggestions follow Create once the name lets go of focus").toBe(false);
    await act(async () => { [...sheet()!.querySelectorAll<HTMLElement>("[data-suggestion]")].at(-1)!.focus(); });
    expect(await tab()).toBe(true);
    expect(document.activeElement).toBe(close);

    await click(close);
    expect(sheet()).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("keeps the card up with a spinner in Create while the bot is made, then slides it away", async () => {
    const { request, finishPost } = slowServer();
    const { made } = await ask(request);
    await type("Ada");
    await click(create());
    expect(sheet()!.getAttribute("aria-busy")).toBe("true");
    expect(create().querySelector(".animate-spin")).not.toBeNull();
    expect(create().disabled, "it keeps its look while it works").toBe(false);
    finishPost();
    await act(async () => { await made; });
    expect(sheet()!.getAttribute("data-phase")).toBe("leaving");
    await wait(260);
    expect(sheet()).toBeNull();
  });

  it("makes one bot however often Create is pressed while it is made, and still slides away", async () => {
    const { calls, request, finishPost } = slowServer();
    const { made } = await ask(request);
    await type("Ada");
    await click(create());
    await click(create());
    await act(async () => { sheet()!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    finishPost();
    await act(async () => { await made; });
    expect(sheet()!.getAttribute("data-phase")).toBe("leaving");
    await wait(260);
    expect(sheet()).toBeNull();
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
  });

  const leave = {
    Escape: () => sheet()!.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
    "the close button": () => sheet()!.querySelector<HTMLElement>("[aria-label='Close']")!.click(),
    "a press on the scrim": () => sheet()!.parentElement!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
  };
  it.each(Object.keys(leave) as Array<keyof typeof leave>)("lets the person leave with %s while the bot is made, and the bot still arrives", async (way) => {
    const { calls, request, finishPost } = slowServer();
    const { made, dispatch } = await ask(request);
    await type("Ada");
    await click(create());
    expect(sheet()!.getAttribute("aria-busy")).toBe("true");
    const close = sheet()!.querySelector<HTMLButtonElement>("[aria-label='Close']")!;
    expect([close.disabled, close.getAttribute("aria-disabled")]).toEqual([false, null]);
    await act(async () => { leave[way](); });
    expect(sheet()).toBeNull();
    expect(calls.filter((call) => call.method === "PATCH"), "it is not made yet").toEqual([]);
    finishPost();
    await finish(made);
    expect(sheet()).toBeNull();
    expect(calls.find((call) => call.method === "PATCH")!.body).toMatchObject({ name: "Ada" });
    expect(dispatch.mock.calls.map(([action]) => action.type)).toContain("botAdded");
  });

  it("stays open on a refusal with what was entered and the reason, and makes the bot on the next Create", async () => {
    const { calls, request } = refusingServer(new Error("mascotBody: Invalid option"));
    const { made, dispatch } = await ask(request);
    await click(sheet()!.querySelector("[data-add-agent-body='softstar']")!);
    await click(sheet()!.querySelector("[data-add-agent-color='amber']")!);
    await click(sheet()!.querySelector("[data-add-agent-prompt='own']")!);
    await typeIn(sheet()!.querySelector<HTMLTextAreaElement>("[data-add-agent-prompt-text]")!, "You plan my trips.");
    await type("Ada");
    await click(create());
    await wait(0);

    expect(sheet()!.querySelector("[role='alert']")!.textContent).toBe("Couldn't make a new bot: mascotBody: Invalid option");
    expect(sheet()!.getAttribute("aria-busy")).toBeNull();
    expect(sheet()!.getAttribute("data-phase")).toBe("open");
    expect(create().disabled).toBe(false);
    expect(create().getAttribute("aria-disabled")).toBeNull();
    expect(sheet()!.querySelector("input")!.value).toBe("Ada");
    expect(sheet()!.querySelector("[data-add-agent-preview]")!.getAttribute("data-add-agent-preview")).toBe("softstar");
    expect(sheet()!.querySelector("[data-add-agent-color][aria-checked='true']")!.getAttribute("data-add-agent-color")).toBe("amber");
    expect(sheet()!.querySelector<HTMLTextAreaElement>("[data-add-agent-prompt-text]")!.value).toBe("You plan my trips.");
    expect(dispatch.mock.calls.map(([action]) => action.type), "the card says it, not the app's error banner").not.toContain("error");

    await click(create());
    expect(sheet()!.querySelector("[role='alert']")).toBeNull();
    await finish(made);
    expect(sheet()).toBeNull();
    expect(calls.find((call) => call.method === "PATCH")!.body).toMatchObject({
      name: "Ada", mascotBody: "softstar", mascotBodyColor: "#f0a030", soul: "You plan my trips.",
    });
  });

  it("shows the bot limit's refusal on the card too, and closing it then makes nothing", async () => {
    const { calls, request } = refusingServer(Object.assign(new Error("This plan has all its bots."), { body: { code: BOT_LIMIT_CODE } }));
    const { made } = await ask(request);
    await type("Ada");
    await click(create());
    await wait(0);
    expect(sheet()!.querySelector("[role='alert']")!.textContent).toBe("Couldn't make a new bot: This plan has all its bots.");
    expect(sheet()!.querySelector("input")!.value).toBe("Ada");
    expect(create().disabled).toBe(false);
    await click(sheet()!.querySelector("[aria-label='Close']")!);
    await act(async () => { await made; });
    expect(sheet()).toBeNull();
    expect(calls.filter((call) => call.method !== "GET")).toEqual([]);
  });
});
