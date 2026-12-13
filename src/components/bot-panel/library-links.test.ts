import { describe, expect, it } from "vitest";
import type { Message } from "@/state/store";
import { arrangeLinks, DEFAULT_LINK_VIEW, libraryLinks, linkDays, type LibraryLink } from "./library-links";

const now = new Date(2026, 11, 13, 15, 0).getTime();
const hoursAgo = (hours: number) => now - hours * 60 * 60 * 1000;
const message = (id: string, role: "bot" | "user", text: string, at: number) => ({ id, role, kind: "text", text, at }) as Message;

const messages = [
  message("m1", "bot", "Old [Slate](https://slate.com/human-interest/2014/bikes.html)", hoursAgo(24 * 10)),
  message("m2", "user", "Look at https://example.com/mine", hoursAgo(30)),
  message("m3", "bot", "See https://www.britannica.com/technology/bicycle", hoursAgo(26)),
  message("m4", "bot", "- [History (Wikipedia)](https://en.wikipedia.org/wiki/History_of_the_bicycle)\n- [Slate](https://slate.com/human-interest/2014/bikes.html)", hoursAgo(1)),
];
const links = libraryLinks({ threadId: "t1" }, messages);
const addresses = (items: readonly LibraryLink[]) => items.map((link) => link.address);

describe("libraryLinks", () => {
  it("collects the web pages the bot's replies name, newest reply first, each once at its newest use", () => {
    expect(addresses(links)).toEqual(["en.wikipedia.org/wiki/History_of_the_bicycle", "slate.com/human-interest/2014/bikes.html", "britannica.com/technology/bicycle"]);
    expect(links[1]).toMatchObject({ messageId: "m4", threadId: "t1", host: "slate.com", title: "Slate" });
  });
});

describe("arrangeLinks", () => {
  const none = new Set<string>();
  it("sorts by date or by name, either way round", () => {
    expect(addresses(arrangeLinks(links, { ...DEFAULT_LINK_VIEW, descending: false }, now, none))[0]).toBe("britannica.com/technology/bicycle");
    expect(addresses(arrangeLinks(links, { ...DEFAULT_LINK_VIEW, by: "name", descending: false }, now, none))).toEqual(["britannica.com/technology/bicycle", "en.wikipedia.org/wiki/History_of_the_bicycle", "slate.com/human-interest/2014/bikes.html"]);
  });

  it("filters to today, the last 7 days, older, or the starred ones", () => {
    const older = libraryLinks({ threadId: "t1" }, [message("m0", "bot", "https://old.example.org/a", hoursAgo(24 * 9))]);
    const all = [...links, ...older];
    expect(addresses(arrangeLinks(all, { ...DEFAULT_LINK_VIEW, when: "today" }, now, none))).toHaveLength(2);
    expect(addresses(arrangeLinks(all, { ...DEFAULT_LINK_VIEW, when: "week" }, now, none))).toHaveLength(3);
    expect(addresses(arrangeLinks(all, { ...DEFAULT_LINK_VIEW, when: "older" }, now, none))).toEqual(["old.example.org/a"]);
    expect(addresses(arrangeLinks(all, { ...DEFAULT_LINK_VIEW, when: "starred" }, now, new Set(["https://old.example.org/a"])))).toEqual(["old.example.org/a"]);
  });

  it("searches titles and addresses, ignoring case", () => {
    expect(addresses(arrangeLinks(links, { ...DEFAULT_LINK_VIEW, query: "WIKIPEDIA" }, now, none))).toEqual(["en.wikipedia.org/wiki/History_of_the_bicycle"]);
    expect(arrangeLinks(links, { ...DEFAULT_LINK_VIEW, query: "nothing like it" }, now, none)).toEqual([]);
  });
});

describe("linkDays", () => {
  it("groups date-sorted links under Today, Yesterday and their dates, and name-sorted ones under no day", () => {
    const days = linkDays(links, "date", now);
    expect(days.map((day) => [day.label, day.links.length])).toEqual([["Today", 2], ["Yesterday", 1]]);
    expect(linkDays(links, "name", now)).toEqual([{ key: "all", label: null, links }]);
    expect(linkDays([], "name", now)).toEqual([]);
  });
});
