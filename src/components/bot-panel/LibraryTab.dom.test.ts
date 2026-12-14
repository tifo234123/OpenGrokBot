// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { BotLibrary } from "../../../shared/bot-library";
import type { Bot, Message } from "@/state/store";

const fixture = vi.hoisted(() => ({ dispatch: vi.fn(), opened: [] as string[], bots: [] as Array<{ id: string }> }));
vi.mock("@/state/store-select", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store-select")>(),
  useStoreDispatch: () => fixture.dispatch,
  useStoreSelector: <T,>(select: (state: { bots: Array<{ id: string }> }) => T) => select({ bots: fixture.bots }),
}));
vi.mock("@/lib/page-open", () => ({ usePageOpener: () => (url: string) => fixture.opened.push(url) }));

const { LibraryTab, LIBRARY_SHOWN } = await import("./LibraryTab");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = (id: string, at: number, url: string, state: "live" | "unpublished" = "live"): Message =>
  ({ id, role: "bot", kind: "text", text: "Published", at, publishedPage: { state, title: `Page ${id}`, url } }) as Message;
const app = (id: string, at: number): Message =>
  ({ id, role: "bot", kind: "app", text: "", at, app: { v: 1, source: { kind: "html" }, title: `App ${id}`, doc: `doc-${id}`, rev: 0 } }) as unknown as Message;
const makeBot = (over: Partial<Bot> = {}): Bot => ({
  id: "scout", threadId: "t1", name: "Scout", title: "", description: "", notifications: true, color: "green", unread: false,
  modelSelection: { instanceId: "x", model: "x" },
  tasks: [
    { threadId: "t1", title: "Launch plan", createdAt: 1 },
    { threadId: "t2", title: "Pricing", createdAt: 2 },
    { threadId: "t3", title: "Old notes", createdAt: 3, archivedAt: 9 },
  ],
  messages: [page("m1", 50, "https://aaaaaaaaaaaaaaaaaaaa.mausbot.page/"), app("m2", 60), page("m3", 70, "https://cccccccccccccccccccc.mausbot.page/", "unpublished")],
  ...over,
}) as Bot;

let library: BotLibrary;
const requests: string[] = [];
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  fixture.dispatch.mockReset();
  fixture.opened.length = 0;
  fixture.bots = [];
  localStorage.clear();
  requests.length = 0;
  library = {
    pages: [
      { threadId: "t2", messageId: "p2", at: 90, title: "Price sheet", url: "https://bbbbbbbbbbbbbbbbbbbb.mausbot.page/" },
      // Unpublished in the open conversation since the server answered: the loaded message wins.
      { threadId: "t1", messageId: "m3", at: 70, title: "Page m3", url: "https://cccccccccccccccccccc.mausbot.page/" },
      { threadId: "t3", messageId: "p3", at: 10, title: "Old page", url: "https://dddddddddddddddddddd.mausbot.page/" },
      // From a conversation deleted since: the panel no longer knows it.
      { threadId: "t9", messageId: "p9", at: 99, title: "Gone page", url: "https://eeeeeeeeeeeeeeeeeeee.mausbot.page/" },
    ],
    apps: [{ threadId: "t2", messageId: "a2", at: 80, title: "Quote calculator" }, { threadId: "t1", messageId: "m2", at: 60, title: "App m2" }],
    files: [{ threadId: "t3", messageId: "f3", at: 5, attachments: [{ path: "/work/report.pdf", kind: "file", name: "report.pdf" }], links: ["/work/notes.md"] }],
  };
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input, "http://x");
    requests.push(url.pathname);
    const body = url.pathname === "/api/bots/scout/library" ? library : { error: "not here" };
    return new Response(JSON.stringify(body), { status: url.pathname === "/api/bots/scout/library" ? 200 : 404, headers: { "content-type": "application/json" } });
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)); });
const rows = (kind: string) => [...host.querySelectorAll<HTMLElement>(`[data-panel-row="${kind}"]`)];
const render = async (bot: Bot) => {
  await act(async () => root.render(createElement(LibraryTab, { bot })));
  await settle();
};

it("lists what the bot made in every conversation, newest first, each with the conversation it came from", async () => {
  await render(makeBot());
  expect(requests).toContain("/api/bots/scout/library");
  expect(rows("page").map((row) => row.textContent)).toEqual(["Price sheetPricing", "Page m1Launch plan", "Old pageOld notes"]);
  expect(rows("app").map((row) => row.textContent)).toEqual(["Quote calculatorPricing", "App m2Launch plan"]);
  const files = host.querySelector('[data-panel-card="files"]')!.textContent;
  expect(files).toContain("report.pdf");
  expect(files).toContain("notes.md");
  expect(files).toContain("Old notes");
  expect(host.textContent).not.toContain("Gone page");
  expect(host.textContent).not.toContain("From this conversation");
  expect(host.querySelector("[data-panel-page]")).toBeNull();
});

it("opens a page by its link, and an app from another conversation at its message there", async () => {
  await render(makeBot());
  await act(async () => rows("page")[0]!.querySelector("button")?.click() ?? rows("page")[0]!.click());
  expect(fixture.opened).toEqual(["https://bbbbbbbbbbbbbbbbbbbb.mausbot.page/"]);
  await act(async () => (rows("app")[0]!.querySelector("button") ?? rows("app")[0]!).click());
  expect(fixture.dispatch).toHaveBeenCalledWith({ type: "switchTask", botId: "scout", threadId: "t2" });
  expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "focusMessage", threadId: "t2", messageId: "a2" });
  fixture.dispatch.mockClear();
  await act(async () => (rows("app")[1]!.querySelector("button") ?? rows("app")[1]!).click());
  expect(fixture.dispatch.mock.calls).toEqual([[{ type: "focusMessage", threadId: "t1", messageId: "m2" }]]);
});

it("names no conversation while the bot has only one, and shows what is loaded when the server cannot answer", async () => {
  library = { pages: [], apps: [], files: [] };
  await render(makeBot({ tasks: [{ threadId: "t1", title: "Launch plan", createdAt: 1 }] }));
  expect(rows("page").map((row) => row.textContent)).toEqual(["Page m1https://aaaaaaaaaaaaaaaaaaaa.mausbot.page/"]);
  expect(rows("app").map((row) => row.textContent)).toEqual(["App m2"]);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  await render(makeBot({ id: "other" }));
  expect(rows("app").map((row) => row.textContent)).toEqual(["App m2Launch plan"]);
});

it("shows the newest few of a long group, then Show all opens the rest in place", async () => {
  library = { pages: [], files: [], apps: Array.from({ length: 30 }, (_, index) => ({ threadId: "t2", messageId: `a${index}`, at: 1_000 - index, title: `App ${index}` })) };
  await render(makeBot({ messages: [] }));
  expect(rows("app")).toHaveLength(LIBRARY_SHOWN);
  expect(rows("app")[0]!.textContent).toContain("App 0");
  const more = host.querySelector<HTMLButtonElement>('[data-library-more="apps"]')!;
  expect(more.textContent).toBe("Show all");
  await act(async () => more.click());
  expect(rows("app")).toHaveLength(30);
  expect(host.querySelector('[data-library-more="apps"]')).toBeNull();
  expect(host.querySelector('[data-library-more="pages"]')).toBeNull();
});

it("draws a shared picture small in front of its name, and keeps the file-type icon for other files", async () => {
  library = { pages: [], apps: [], files: [{ threadId: "t2", messageId: "f2", at: 5, attachments: [{ path: "/work/chart.png", kind: "file", name: "chart.png" }, { path: "/work/report.pdf", kind: "file", name: "report.pdf" }, { path: "/work/huge.jpg", kind: "file", name: "huge.jpg" }], links: [] }] };
  const files: string[] = [];
  const { createObjectURL, revokeObjectURL } = URL;
  const revoked: string[] = [];
  URL.createObjectURL = () => "blob:chart";
  URL.revokeObjectURL = (made: string) => { revoked.push(made); };
  try {
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input, "http://x");
      if (url.pathname === "/api/bots/scout/library") return new Response(JSON.stringify(library), { status: 200, headers: { "content-type": "application/json" } });
      const path = (JSON.parse(String(init?.body)) as { path: string }).path;
      files.push(`${url.pathname} ${path}`);
      if (path === "/work/huge.jpg") return new Response("x", { status: 200, headers: { "content-type": "image/jpeg", "content-length": String(9 * 1024 * 1024) } });
      return new Response(new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), { status: 200 });
    }));
    await render(makeBot({ messages: [] }));
    expect(files).toEqual(["/api/threads/t2/messages/f2/file /work/chart.png", "/api/threads/t2/messages/f2/file /work/huge.jpg"]);
    const pictures = [...host.querySelectorAll<HTMLImageElement>("[data-library-thumbnail]")];
    expect(pictures.map((image) => image.getAttribute("src"))).toEqual(["blob:chart"]);
    expect(pictures[0]!.closest("button")!.textContent).toContain("chart.png");
    act(() => { pictures[0]!.dispatchEvent(new Event("error")); });
    expect(host.querySelector("[data-library-thumbnail]")).toBeNull();
    expect([...host.querySelectorAll("button")].some((button) => button.textContent?.includes("chart.png"))).toBe(true);
    act(() => root.unmount());
    expect(revoked).toEqual(["blob:chart"]);
    root = createRoot(host);
  } finally {
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  }
});

const DAY = 24 * 60 * 60 * 1000;
const reply = (id: string, text: string, at: number): Message => ({ id, role: "bot", kind: "text", text, at }) as Message;
const linked = (count: number, now: number) => Array.from({ length: count }, (_, index) =>
  reply(`r${index}`, `[Page ${index}](https://site${String(index).padStart(2, "0")}.example.org/p)`, now - index * 1000));
const linkRows = () => rows("link").map((row) => row.querySelector("button > span:last-child > span")!.textContent);
const linksCard = () => host.querySelector<HTMLElement>('[data-panel-card="links"]')!;
const type = (field: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
});
const pick = async (label: string) => {
  if (!document.querySelector("[role=menu]")) await act(async () => linksCard().querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click());
  const item = [...document.querySelectorAll<HTMLElement>("[role=menuitemradio]")].find((entry) => entry.textContent === label);
  if (!item) throw new Error(`no menu item ${label}`);
  await act(async () => item.click());
};

it("lists the links of the bot's replies with marks it draws itself, asking no other site for a picture", async () => {
  library = { pages: [], apps: [], files: [] };
  const now = Date.now();
  await render(makeBot({ messages: [
    reply("r1", "[Docs](https://docs.example.org/guide) and http://192.168.1.10:8080/admin and [Repo](https://github.com/acme/app)", now),
  ] }));
  expect(linkRows()).toEqual(["docs.example.org/guide", "192.168.1.10:8080/admin", "github.com/acme/app"]);
  expect(linksCard().querySelector("img")).toBeNull();
  expect(linksCard().innerHTML).not.toContain("favicon");
  expect([...linksCard().querySelectorAll("[data-source-mark]")].map((mark) => mark.firstElementChild!.getAttributeNames().find((name) => name.startsWith("data-"))))
    .toEqual(["data-letter-tile", "data-source-globe", "data-app-mark"]);
  expect(requests.every((path) => path === "/api/bots/scout/library")).toBe(true);
  expect(linksCard().querySelector("[data-card-label]")!.textContent).toBe("Links");
  expect(linksCard().querySelector("[data-library-links-hint]")!.textContent).toBe("From this conversation, plus the links you starred. Stars are saved on this device only.");
});

it("shows the newest links, then Show all opens the rest in place", async () => {
  library = { pages: [], apps: [], files: [] };
  await render(makeBot({ messages: linked(23, Date.now()) }));
  expect(rows("link")).toHaveLength(20);
  expect(linkRows()[0]).toBe("site00.example.org/p");
  await act(async () => host.querySelector<HTMLButtonElement>('[data-library-more="links"]')!.click());
  expect(rows("link")).toHaveLength(23);
  expect(host.querySelector('[data-library-more="links"]')).toBeNull();
});

it("sorts and filters the links from the menu", async () => {
  library = { pages: [], apps: [], files: [] };
  const now = Date.now();
  await render(makeBot({ messages: [
    reply("r1", "[B](https://bravo.example.org/)", now),
    reply("r2", "[A](https://alpha.example.org/)", now - 1000),
    reply("r3", "[C](https://charlie.example.org/)", now - 30 * DAY),
  ] }));
  expect(linkRows()).toEqual(["bravo.example.org", "alpha.example.org", "charlie.example.org"]);
  await pick("Name");
  expect(linkRows()).toEqual(["charlie.example.org", "bravo.example.org", "alpha.example.org"]);
  await pick("Ascending");
  expect(linkRows()).toEqual(["alpha.example.org", "bravo.example.org", "charlie.example.org"]);
  await pick("Older");
  expect(linkRows()).toEqual(["charlie.example.org"]);
  await pick("Starred");
  expect(linkRows()).toEqual([]);
  expect(linksCard().querySelector('[data-panel-no-match="links"]')!.textContent).toBe("No links match");
  expect(host.querySelector("[data-panel-empty]")).toBeNull();
});

it("searches the links, says when none match, and gives focus back to the search button when the search closes", async () => {
  library = { pages: [], apps: [], files: [] };
  await render(makeBot({ messages: linked(3, Date.now()) }));
  const search = linksCard().querySelector<HTMLButtonElement>("[data-library-search]")!;
  const field = () => linksCard().querySelector<HTMLInputElement>('input[type="search"]');
  await act(async () => search.click());
  await type(field()!, "SITE01");
  expect(linkRows()).toEqual(["site01.example.org/p"]);
  await type(field()!, "nothing like it");
  expect(linksCard().querySelector('[data-panel-no-match="links"]')!.textContent).toBe("No links match");
  expect(host.querySelector("[data-panel-empty]")).toBeNull();
  field()!.focus();
  await act(async () => { field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(field()).toBeNull();
  expect(document.activeElement).toBe(search);
  expect(rows("link")).toHaveLength(3);
  await act(async () => search.click());
  field()!.focus();
  await act(async () => search.click());
  expect(field()).toBeNull();
  expect(document.activeElement).toBe(search);
});

it("keeps a bot's starred link listed while another conversation is open, and each bot's stars apart", async () => {
  library = { pages: [], apps: [], files: [] };
  const now = Date.now();
  await render(makeBot({ messages: [reply("r1", "[Guide](https://docs.example.org/guide#install)", now)] }));
  await act(async () => host.querySelector<HTMLButtonElement>("[data-link-star]")!.click());
  expect(host.querySelector("[data-link-star]")!.getAttribute("aria-pressed")).toBe("true");
  const stored = JSON.parse(localStorage.getItem("omb-library-favourites")!) as Record<string, Array<{ page: string; title: string; at: number }>>;
  expect(Object.keys(stored)).toEqual(["scout"]);
  expect(stored.scout!.map(({ page, title }) => ({ page, title }))).toEqual([{ page: "https://docs.example.org/guide", title: "Guide" }]);

  await render(makeBot({ threadId: "t2", messages: [reply("r9", "[Other](https://other.example.org/)", now + 60_000)] }));
  expect(linkRows()).toEqual(["other.example.org", "docs.example.org/guide"]);
  expect(rows("link").map((row) => row.querySelector("[data-link-star]")!.getAttribute("aria-pressed"))).toEqual(["false", "true"]);

  await render(makeBot({ id: "writer", threadId: "w1", messages: [reply("r1", "[Guide](https://docs.example.org/guide)", now)] }));
  expect(linkRows()).toEqual(["docs.example.org/guide"]);
  expect(host.querySelector("[data-link-star]")!.getAttribute("aria-pressed")).toBe("false");

  await render(makeBot({ id: "writer", threadId: "w1", messages: [] }));
  expect(host.querySelector('[data-panel-card="links"]')).toBeNull();
});

it("forgets the stars of a bot that is gone once the bots are known", async () => {
  library = { pages: [], apps: [], files: [] };
  const star = { page: "https://docs.example.org/guide", title: "Guide", at: 5 };
  localStorage.setItem("omb-library-favourites", JSON.stringify({ scout: [star], deleted: [star], writer: [star] }));
  await render(makeBot());
  expect(Object.keys(JSON.parse(localStorage.getItem("omb-library-favourites")!) as object)).toEqual(["scout", "deleted", "writer"]);
  fixture.bots = [{ id: "writer" }];
  await render(makeBot());
  expect(JSON.parse(localStorage.getItem("omb-library-favourites")!)).toEqual({ scout: [star], writer: [star] });
});
