import { describe, expect, it, vi } from "vitest";
vi.mock("../Sidebar", () => ({ openBotContextMenu: () => {}, useVisibleMessages: () => [], botRowProps: () => ({}) }));
vi.mock("../lazy-views", () => ({ SearchResults: () => null }));
import type { Bot } from "@/state/store";
import { homeGridBots } from "./HomeBotGrid";
import { homeViewBots } from "./HomeView";
import { launchSplashDue, SPLASH_SEEN_KEY } from "./LaunchSplash";

const bot = (id: string, extra: Partial<Bot> = {}) => ({ id, name: id, ...extra }) as Bot;

describe("homeGridBots", () => {
  it("keeps each bot once, in the order of the lists", () => {
    const a = bot("a"), b = bot("b"), c = bot("c");
    expect(homeGridBots([a, null], [b, a], [c, b]).map((one) => one.id)).toEqual(["a", "b", "c"]);
  });
});

describe("homeViewBots", () => {
  it("puts the Chief of Staff first and leaves out hidden bots", () => {
    const bots = [bot("scout"), bot("chief", { chiefOfStaff: true }), bot("gone", { hidden: true })];
    expect(homeViewBots(bots, "").map((one) => one.id)).toEqual(["chief", "scout"]);
  });

  it("orders bots as the sidebar does: the main tile, the pinned, the rest, then each department in the saved order", () => {
    const bots = [
      bot("loose"), bot("ops-bot", { section: "Ops" }), bot("pinned", { pinned: true }), bot("art-bot", { section: "Art" }),
      bot("art-chief", { section: "Art", chiefOfStaff: true }), bot("chief", { chiefOfStaff: true }),
    ];
    expect(homeViewBots(bots, "", { sections: ["Art", "Ops"] }).map((one) => one.id)).toEqual(["chief", "pinned", "loose", "art-chief", "art-bot", "ops-bot"]);
    expect(homeViewBots(bots, "", { sections: ["Ops", "Art"] }).map((one) => one.id)).toEqual(["chief", "pinned", "loose", "ops-bot", "art-chief", "art-bot"]);
  });

  it("leaves out the bot still being welcomed, as the sidebar does", () => {
    expect(homeViewBots([bot("scout"), bot("new")], "", { welcoming: "new" }).map((one) => one.id)).toEqual(["scout"]);
  });

  it("filters by name as the person types", () => {
    expect(homeViewBots([bot("Scout"), bot("Writer")], "wri").map((one) => one.id)).toEqual(["Writer"]);
  });
});

describe("launchSplashDue", () => {
  const empty = { getItem: () => null };
  it("shows once per window session in Simple mode", () => {
    expect(launchSplashDue(empty, false, false)).toBe(true);
    expect(launchSplashDue({ getItem: (key: string) => (key === SPLASH_SEEN_KEY ? "1" : null) }, false, false)).toBe(false);
  });

  it("never shows in Advanced mode or under automation", () => {
    expect(launchSplashDue(empty, false, true)).toBe(false);
    expect(launchSplashDue(empty, true, false)).toBe(false);
  });
});
