import { describe, expect, it } from "vitest";
import { botAccentPalette, botAccentStyle } from "./bot-accent";
import { contrastRatio } from "./color-contrast";
import { MAUS_COLOR_NAMES } from "./mascot";

const accent = (style: ReturnType<typeof botAccentStyle>) => style as Record<string, string>;

describe("botAccentStyle", () => {
  it("takes the mascot's body tint over the named colour, and the named colour when the tint is missing or malformed", () => {
    expect(botAccentPalette({ color: "green", mascotBodyColor: "#3366FF" })).toBe("#3366FF");
    expect(botAccentPalette({ color: "yellow" })).toBe("#D8A729");
    expect(botAccentPalette({ color: "yellow", mascotBodyColor: "blue" })).toBe("#D8A729");
  });

  it.each([
    ...MAUS_COLOR_NAMES.map((color) => ({ color, mascotBodyColor: undefined })),
    ...["#fff3a0", "#808080", "#ffffff", "#3366ff", "#000000"].map((mascotBodyColor) => ({ color: "green" as const, mascotBodyColor })),
  ])("always sets the fill and its ink together, reading at 4.5:1 ($color, $mascotBodyColor)", (bot) => {
    const style = accent(botAccentStyle(bot));
    expect(Object.keys(style).sort()).toEqual(["--bot-accent", "--bot-accent-ink"]);
    expect(style["--bot-accent"]).toMatch(/^#[0-9a-f]{6}$/i);
    expect(style["--bot-accent-ink"]).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrastRatio(style["--bot-accent"]!, style["--bot-accent-ink"]!)).toBeGreaterThanOrEqual(4.5);
  });

  it("sets nothing without a bot, so readers fall back to the app's accent", () => {
    expect(botAccentStyle(undefined)).toBeUndefined();
  });
});
