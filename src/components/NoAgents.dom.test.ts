// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";

const dispatch = vi.fn();
const session = vi.hoisted(() => ({ ownerOrAdmin: true as boolean | null, team: undefined as { id: string; name: string } | undefined }));
vi.mock("@/state/store-select", () => ({
  useStoreDispatch: () => dispatch,
  useStoreSelector: <T>(select: (state: { config: { team?: unknown } }) => T) => select({ config: { team: session.team } }),
}));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => session.ownerOrAdmin }));
const { NoAgents, SidebarNoAgents, canAddAgent, noAgentsYet } = await import("./NoAgents");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  setLocale("en");
  dispatch.mockClear();
  session.ownerOrAdmin = true;
  session.team = undefined;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

const buttons = () => [...host.querySelectorAll("button")];

describe("noAgentsYet", () => {
  it("counts only bots the sidebar shows", () => {
    expect(noAgentsYet([])).toBe(true);
    expect(noAgentsYet([{ hidden: true }, { movedTo: { team: { id: "t", name: "Cloud" }, at: 1 } } as never])).toBe(true);
    expect(noAgentsYet([{ hidden: true }, {}])).toBe(false);
  });

  it("does not count the built-in Personality Creator as one of the person's agents", () => {
    expect(noAgentsYet([{ id: "personality-creator" }])).toBe(true);
    expect(noAgentsYet([{ id: "personality-creator" }, { id: "ada" }])).toBe(false);
  });
});

describe("canAddAgent", () => {
  it("allows an owner or admin, a Team Cloud's member, and a session not yet known", () => {
    expect(canAddAgent(true, undefined)).toBe(true);
    expect(canAddAgent(null, undefined)).toBe(true);
    expect(canAddAgent(false, { id: "t", name: "Cloud" })).toBe(true);
    expect(canAddAgent(false, undefined)).toBe(false);
  });
});

describe("the empty state", () => {
  it("offers the chat's place one way forward, Add agent, which opens the Add agent sheet", async () => {
    await act(async () => root.render(createElement(NoAgents)));
    expect(host.querySelector("h1")!.textContent).toBe("No agents yet");
    expect(buttons().map((button) => button.textContent)).toEqual(["Add agent"]);
    await act(async () => buttons()[0]!.click());
    expect(dispatch.mock.calls).toEqual([[{ type: "newBot" }]]);
  });

  it.each([[false, undefined], [null, undefined], [false, { id: "t", name: "Cloud" }]])("offers Add agent only where the server lets this session add one (admin: %s, team: %o)", async (ownerOrAdmin, team) => {
    session.ownerOrAdmin = ownerOrAdmin;
    session.team = team;
    await act(async () => root.render(createElement(NoAgents)));
    expect(host.querySelector("h1")!.textContent).toBe("No agents yet");
    expect(buttons().map((button) => button.textContent)).toEqual(ownerOrAdmin === false && !team ? [] : ["Add agent"]);
  });

  it.each([[false, "Add agent"], [true, ""]])("keeps Add agent in the sidebar, folded to its avatars too (%s)", async (icons, label) => {
    await act(async () => root.render(createElement(SidebarNoAgents, { icons })));
    const [add, ...others] = buttons();
    expect(others).toEqual([]);
    expect(add!.textContent).toBe(label);
    expect(add!.getAttribute("aria-label") ?? add!.textContent).toBe("Add agent");
    await act(async () => add!.click());
    expect(dispatch.mock.calls).toEqual([[{ type: "newBot" }]]);
  });
});
