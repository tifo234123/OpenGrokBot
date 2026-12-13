// @vitest-environment happy-dom
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import type { Action, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: { config: null, bots: [{ id: "ada", color: "green" }] },
  cards: [
    { slug: "gmail", label: "Gmail", blurb: "Read and send email", logo: null, domain: null },
    { slug: "googlecalendar", label: "Google Calendar", blurb: "Read and create events", logo: null, domain: null },
  ],
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/state/store-select", () => ({ useStoreSelector: <T,>(pick: (state: typeof fixture.state) => T) => pick(fixture.state), useStoreDispatch: () => fixture.dispatch }));
vi.mock("@/lib/app-catalog-cache", () => {
  const catalog = { cards: fixture.cards, source: "curated", pagination: null, configured: false, mode: "unavailable", setup: undefined };
  return {
    appCatalogMemory: () => null, loadAppCatalog: async () => catalog, onAppCatalog: () => () => {},
    cardsBySlug: ({ cards }: typeof catalog) => new Map(cards.map((card) => [card.slug, card])),
  };
});
vi.mock("@/lib/connected-apps", () => ({ preloadConnectedApps: async () => ({ services: { gmail: { connected: true } }, authoritative: true }) }));
const { ChatMarkdown } = await import("./ChatMarkdown");
const { StreamingReplyContext } = await import("@/state/live-reply");
const { NewBotNameHost } = await import("./NewBotName");
const { makeNewBot } = await import("@/lib/new-bot");
const { pendingPluginsSearch } = await import("@/lib/plugins-search");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const draft = {
  name: "Inbox Helper", body: "droplet", color: "coral", summary: "Sorts your email and drafts replies.",
  systemPrompt: "You are an email helper.\n\nAsk before sending anything.", apps: ["gmail", "googlecalendar", "made-up-crm"],
};
const message = `Here is a draft.\n\n\`\`\`agent-draft\n${JSON.stringify(draft, null, 2)}\n\`\`\``;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  setLocale("en");
  fixture.dispatch.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

const card = () => host.querySelector<HTMLElement>("[data-agent-draft]");
async function render(text: string, agentDrafts = true, streaming = false) {
  await act(async () => root.render(createElement(StreamingReplyContext, { value: streaming },
    createElement(Fragment, null, createElement(ChatMarkdown, { text, agentDrafts }), createElement(NewBotNameHost)))));
  await act(async () => { await Promise.resolve(); });
}

describe("an agent draft in chat", () => {
  it("draws the draft as a card, not its JSON: face, name, job, folded instructions and only the catalog's apps", async () => {
    await render(message);
    expect(host.textContent).toContain("Here is a draft.");
    expect(host.textContent).not.toContain("\"systemPrompt\"");
    expect(card()!.querySelector("[data-gloss-body]")!.getAttribute("data-gloss-body")).toBe("droplet");
    expect([...card()!.querySelectorAll("stop")].map((stop) => stop.getAttribute("stop-color")?.toLowerCase())).toContain("#e5634e");
    expect(card()!.querySelector("[data-agent-draft-name]")!.textContent).toBe("Inbox Helper");
    expect(card()!.textContent).toContain("Sorts your email and drafts replies.");
    expect(card()!.querySelector("[data-agent-draft-prompt]")).toBeNull();
    expect([...card()!.querySelectorAll("[data-agent-draft-app]")].map((row) => row.getAttribute("data-agent-draft-app"))).toEqual(["gmail", "googlecalendar"]);
    expect(card()!.querySelector("[data-agent-draft-app='gmail'] [data-agent-draft-connected]")).not.toBeNull();
    const connect = card()!.querySelector<HTMLButtonElement>("[data-agent-draft-app='googlecalendar'] button")!;
    expect(connect.textContent).toBe("Connect");
    await act(async () => connect.click());
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "togglePlugins", open: true, surface: "apps" });
    expect(pendingPluginsSearch()).toBe("Google Calendar");
  });

  it("leaves a block that is not a draft as code", async () => {
    await render("```agent-draft\n{\"name\": \"Half\"}\n```");
    expect(card()).toBeNull();
    expect(host.querySelector("pre")!.textContent).toContain("\"name\": \"Half\"");
  });

  it("leaves a draft as code in a reply that is not the Personality Creator's", async () => {
    await render(message, false);
    expect(card()).toBeNull();
    expect(host.querySelector("pre")!.textContent).toContain("\"systemPrompt\"");
  });

  it("shows a draft still being written as a draft only in the Personality Creator's reply", async () => {
    const writing = "```agent-draft\n{\"name\": \"Ha";
    await render(writing, true, true);
    expect(host.querySelector("[data-agent-draft-pending]")).not.toBeNull();
    await render(writing, false, true);
    expect(host.querySelector("[data-agent-draft-pending]")).toBeNull();
    expect(host.querySelector("pre")!.textContent).toContain("\"name\": \"Ha");
  });

  it("opens Add agent filled in from the draft, with the instructions as edited on the card, and says which apps are left to connect", async () => {
    const calls: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
    const request = vi.fn(async (path: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      calls.push({ method: init?.method ?? "GET", path, body });
      if (path === "/api/bot-defaults") return { defaults: { profile: {}, memory: {}, skills: [], routines: [] }, modelSelection: { instanceId: "claude", model: "sonnet" }, suggestedName: "Pixel" };
      if (path === "/api/bots" && init?.method === "POST") return { bot: { id: "made", threadId: "made-main", name: body.name, color: "green", messages: [] } as unknown as Bot };
      return { bot: body };
    });
    const sent: Action[] = [];
    let made: Promise<void> | undefined;
    fixture.dispatch.mockImplementation((action: Action) => {
      sent.push(action);
      if (action.type === "newBot") made = makeNewBot(action, [], (next) => sent.push(next), false, request as never);
    });
    await render(message);
    await act(async () => card()!.querySelector<HTMLButtonElement>("[data-agent-draft-toggle]")!.click());
    const prompt = card()!.querySelector<HTMLTextAreaElement>("[data-agent-draft-prompt]")!;
    expect(prompt.value).toBe(draft.systemPrompt);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(prompt, "You are a careful email helper.");
      prompt.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => card()!.querySelector<HTMLButtonElement>("[data-agent-draft-create]")!.click());

    const sheet = document.querySelector<HTMLFormElement>("[data-new-bot-name]")!;
    expect(sheet.querySelector("input")!.value).toBe("Inbox Helper");
    expect(sheet.querySelector("[data-add-agent-preview]")!.getAttribute("data-add-agent-preview")).toBe("droplet");
    expect(sheet.querySelector("[data-add-agent-color][aria-checked='true']")!.getAttribute("data-add-agent-color")).toBe("orange");
    expect(sheet.querySelector<HTMLTextAreaElement>("[data-add-agent-prompt-text]")!.value).toBe("You are a careful email helper.");
    await act(async () => [...sheet.querySelectorAll("button")].find((button) => button.type === "submit")!.click());
    await act(async () => { await made; });

    expect(calls.find((call) => call.method === "PATCH")!.body).toMatchObject({ name: "Inbox Helper", color: "orange", mascotBodyColor: "#f07030", mascotBody: "droplet", soul: "You are a careful email helper." });
    expect(sent).toContainEqual(expect.objectContaining({ type: "botAdded", bot: expect.objectContaining({ id: "made" }) }));
    expect(sent).toContainEqual({ type: "notice", notice: { kind: "note", botName: null, text: "Inbox Helper will need Google Calendar. Connect them in Plugins." } });
  });
});
