import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./PlaceGroupHeader", () => ({ PlaceGroupHeader: () => null }));
vi.mock("./PlaceFilter", () => ({ PlaceFilter: () => null }));
vi.mock("./SidebarSectionHeader", () => ({ SidebarSectionHeader: ({ name }: { name: string }) => h("h3", null, name) }));
vi.mock("./SidebarSimpleRail", () => ({ SidebarRailSeparator: () => null }));

import type { PlacedBot } from "@/lib/place-rows";
import type { Bot } from "@/state/store";
import { PlaceGroups, type PlaceList } from "./PlaceGroups";
import type { BotRowProps } from "./Sidebar";

const placed = (id: string, section?: string) => ({ id, name: id, section, placedFrom: { place: { key: "server" }, chief: false } }) as unknown as PlacedBot;
const server = {
  own: { key: "server", here: false, kind: "server", state: "ready", sections: ["Ops"] }, name: "Server", health: { line: "", dim: false },
  bots: [placed("ada"), placed("bo"), placed("cy", "Ops")], count: 3,
} as unknown as PlaceList["places"][number];
const list = {
  places: [server], here: server, filter: null, grouped: true, ownShown: true, searching: true, icons: false, coversRail: false,
  chiefAsBefore: false, collapsed: () => false,
} as PlaceList;

const draw = (tiles?: (bots: readonly Bot[]) => React.ReactNode) => renderToStaticMarkup(h(PlaceGroups, {
  list, simple: true, dispatch: () => {}, row: (bot: Bot) => ({ bot }) as BotRowProps,
  Item: ({ bot }: BotRowProps) => h("li", { "data-row": bot.id }), tiles,
}));
const found = (html: string, attribute: string) => [...html.matchAll(new RegExp(`${attribute}="([^"]*)"`, "g"))].map((match) => match[1]);

describe("another place's bots in the list", () => {
  it("are rows, one for each bot", () => {
    const html = draw();
    expect(found(html, "data-row")).toEqual(["ada", "bo", "cy"]);
  });

  it("are all tiles where the list is Home, each group under its own label and none left as a row", () => {
    const html = draw((bots) => h("div", { "data-tiles": bots.map((bot) => bot.id).join(" ") }));
    expect(found(html, "data-tiles")).toEqual(["ada bo", "cy"]);
    expect(found(html, "data-row")).toEqual([]);
    expect(html.indexOf("<h3>Ops</h3>")).toBeLessThan(html.indexOf('data-tiles="cy"'));
    expect(html.indexOf("<h3>Ops</h3>")).toBeGreaterThan(html.indexOf('data-tiles="ada bo"'));
  });
});
