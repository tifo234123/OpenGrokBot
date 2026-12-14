// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it } from "vitest";

import { pruneLinkStars, setLinkStarred, starredLinks, useStarredLinks } from "./library-favourites.local";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "omb-library-favourites";
const guide = { page: "https://docs.example.org/guide", title: "Guide" };
const news = { page: "https://news.example.org/today", title: "News" };

beforeEach(() => localStorage.clear());

describe("starred Library links", () => {
  it("keeps each bot's stars apart under the omb- key", () => {
    setLinkStarred("scout", guide, true, 10);
    setLinkStarred("writer", news, true, 20);
    setLinkStarred("writer", guide, true, 30);
    expect(starredLinks("scout")).toEqual([{ ...guide, at: 10 }]);
    expect(starredLinks("writer")).toEqual([{ ...news, at: 20 }, { ...guide, at: 30 }]);
    setLinkStarred("writer", guide, false);
    expect(starredLinks("scout")).toEqual([{ ...guide, at: 10 }]);
    expect(starredLinks("writer")).toEqual([{ ...news, at: 20 }]);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ scout: [{ ...guide, at: 10 }], writer: [{ ...news, at: 20 }] });
    expect(Object.keys(localStorage)).toEqual([KEY]);
  });

  it.each([
    ["text that is not JSON", "{not json"],
    ["a list", JSON.stringify([guide])],
    ["a number", "7"],
    ["null", "null"],
  ])("reads %s as no stars, and stars over it", (_name, raw) => {
    localStorage.setItem(KEY, raw);
    expect(starredLinks("scout")).toEqual([]);
    setLinkStarred("scout", guide, true, 10);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ scout: [{ ...guide, at: 10 }] });
  });

  it("drops the entries of a stored list that are not stars and keeps the rest", () => {
    localStorage.setItem(KEY, JSON.stringify({
      scout: [{ ...guide, at: 10 }, "https://bare.example.org/", { page: 4, title: "Bad", at: 1 }, { ...news, at: "soon" }, null, { ...news, at: 20, extra: true }],
      writer: "not a list",
    }));
    expect(starredLinks("scout")).toEqual([{ ...guide, at: 10 }, { ...news, at: 20 }]);
    expect(starredLinks("writer")).toEqual([]);
  });

  it("forgets the stars of bots that are gone", () => {
    setLinkStarred("scout", guide, true, 10);
    setLinkStarred("deleted", news, true, 20);
    pruneLinkStars(new Set(["scout", "writer"]));
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ scout: [{ ...guide, at: 10 }] });
    expect(starredLinks("deleted")).toEqual([]);
  });

  it("shows a star made in another window when its storage event arrives", async () => {
    const seen: string[][] = [];
    const Probe = () => {
      seen.push(useStarredLinks("scout").map((star) => star.page));
      return null;
    };
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(createElement(Probe)));
    expect(seen.at(-1)).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify({ scout: [{ ...guide, at: 10 }] }));
    await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: "omb-something-else" })); });
    expect(seen.at(-1)).toEqual([]);
    await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: KEY })); });
    expect(seen.at(-1)).toEqual(["https://docs.example.org/guide"]);
    await act(async () => root.unmount());
  });
});
