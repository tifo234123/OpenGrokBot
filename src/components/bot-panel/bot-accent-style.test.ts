import { describe, expect, it } from "vitest";

import type { Bot } from "@/state/store";
import { botAccentStyle } from "./bot-accent-style";

const accent = (bot: { color: string; mascotBodyColor?: string | null }) =>
  (botAccentStyle(bot as Pick<Bot, "color" | "mascotBodyColor">) as Record<string, string | undefined>)["--bot-accent"];

describe("botAccentStyle", () => {
  it("tints with the bot's own body colour when that is a hex colour", () => {
    expect(accent({ color: "green", mascotBodyColor: "#1E90FF" })).toBe("#1E90FF");
    expect(accent({ color: "green", mascotBodyColor: "#abc" })).toBe("#abc");
  });

  it.each(["ink", "red", "#12", "#12345g", "rgb(1, 2, 3)", "var(--x)", ""])("falls back to the named colour when the body colour is %j", (mascotBodyColor) => {
    expect(accent({ color: "blue", mascotBodyColor })).toBe("#377FE6");
  });

  it("keeps the app's accent for a grey bot and for a colour name it does not know", () => {
    for (const color of ["silver", "chrome", "ink", "toString"]) {
      expect(botAccentStyle({ color, mascotBodyColor: "ink" } as never)).toEqual({});
    }
  });
});
