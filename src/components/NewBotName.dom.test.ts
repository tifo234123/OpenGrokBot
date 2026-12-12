// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import type { Action, Bot } from "@/state/store";
import type { TeamPeople } from "@/state/team-people";

const fixture = vi.hoisted(() => ({ team: null as TeamPeople | null, state: { config: null as { team?: { name: string } } | null, bots: [{ color: "green" }] } }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/state/thread-navigation", async (importOriginal) => ({ ...await importOriginal<typeof import("@/state/thread-navigation")>(), openBot: vi.fn() }));
vi.mock("@/state/store-select", () => ({ useStoreSelector: <T,>(pick: (state: typeof fixture.state) => T) => pick(fixture.state) }));
vi.mock("@/state/team-people", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/team-people")>(), currentTeamPeople: () => fixture.team,
}));
const { NewBotNameHost } = await import("./NewBotName");
const { makeNewBot } = await import("@/lib/new-bot");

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

const sheet = () => document.querySelector<HTMLFormElement>("[data-new-bot-name]");
const create = () => [...sheet()!.querySelectorAll("button")].find((button) => button.type === "submit")!;
async function click(element: Element) { await act(async () => { (element as HTMLElement).click(); }); }
async function type(text: string) {
  const input = sheet()!.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function ask(request: never) {
  const dispatch = vi.fn<(action: Action) => void>();
  let made!: Promise<void>;
  await act(async () => { made = makeNewBot({ type: "newBot" }, [], dispatch, false, request); });
  return { made, dispatch };
}

let root: Root;
beforeEach(async () => {
  setLocale("en");
  fixture.team = null;
  fixture.state = { config: null, bots: [{ color: "green" }] };
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root.render(createElement(NewBotNameHost)); });
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

describe("Add agent", () => {
  it("needs a name before Create, previews the avatar in the colour picked, and makes the bot in that name, avatar and colour", async () => {
    const { calls, request } = server();
    const { made } = await ask(request);
    expect(sheet()!.querySelector("h2")!.textContent).toBe("Add agent");
    expect(create().disabled).toBe(true);
    expect(sheet()!.querySelector("[data-add-agent-color][aria-checked='true']")!.getAttribute("data-add-agent-color"), "a colour no bot wears yet").toBe("blue");

    await click(sheet()!.querySelector("[data-add-agent-body='softstar']")!);
    await click(sheet()!.querySelector("[data-add-agent-color='coral']")!);
    const preview = sheet()!.querySelector("[data-add-agent-preview]")!;
    expect(preview.getAttribute("data-add-agent-preview")).toBe("softstar");
    expect(preview.querySelector("[data-gloss-body]")!.getAttribute("data-gloss-body")).toBe("softstar");
    expect([...preview.querySelectorAll("stop")].map((stop) => stop.getAttribute("stop-color")?.toLowerCase())).toContain("#e5634e");

    await type("   ");
    expect(create().disabled, "a blank name is no name").toBe(true);
    await type(" Ada ");
    expect(create().disabled).toBe(false);
    await click(create());
    await act(async () => { await made; });

    expect(sheet()).toBeNull();
    expect(calls.find((call) => call.method === "POST")!.body).toMatchObject({ name: "Ada" });
    expect(calls.find((call) => call.method === "PATCH")!.body).toMatchObject({
      name: "Ada", color: "coral", mascotBody: "softstar", mascotBodyColor: "#e5634e", avatarCrop: "mascot",
    });
  });

  it("asks who can use it only on a team, and Cancel makes nothing", async () => {
    const off = server();
    const { made, dispatch } = await ask(off.request);
    expect(sheet()!.querySelector("[data-new-bot-audience]")).toBeNull();
    await click([...sheet()!.querySelectorAll("button")].find((button) => button.textContent === "Cancel")!);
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
