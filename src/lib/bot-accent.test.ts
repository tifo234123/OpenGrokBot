import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { botAccentPalette, botAccentStyle, type AccentBot } from "./bot-accent";
import { contrastRatio } from "./color-contrast";
import { MAUS_COLOR_NAMES } from "./mascot";

const accent = (style: ReturnType<typeof botAccentStyle>) => style as Record<string, string>;
const unknown = { color: "maroon" } as unknown as AccentBot;

describe("botAccentPalette", () => {
  it("takes the mascot's body tint over the named colour, and the named colour when the tint is missing or malformed", () => {
    expect(botAccentPalette({ color: "green", mascotBodyColor: "#3366FF" })).toBe("#3366FF");
    expect(botAccentPalette({ color: "yellow" })).toBe("#D8A729");
    expect(botAccentPalette({ color: "yellow", mascotBodyColor: null })).toBe("#D8A729");
    expect(botAccentPalette({ color: "yellow", mascotBodyColor: "blue" })).toBe("#D8A729");
    expect(botAccentPalette({ color: "yellow", mascotBodyColor: "#12345" })).toBe("#D8A729");
  });

  it("widens a 3-digit tint and drops the alpha of an 8-digit one", () => {
    expect(botAccentPalette({ color: "green", mascotBodyColor: "#3aF" })).toBe("#33aaFF");
    expect(botAccentPalette({ color: "green", mascotBodyColor: "#3366ff80" })).toBe("#3366ff");
  });

  it("reads ink, in any case, as the skin's ink and never as a named colour", () => {
    expect(botAccentPalette({ color: "green", mascotBodyColor: "ink" })).toBe("ink");
    expect(botAccentPalette({ color: "green", mascotBodyColor: " INK " })).toBe("ink");
  });

  it("has nothing for a named colour this build does not know", () => {
    expect(botAccentPalette(unknown)).toBeUndefined();
    expect(botAccentPalette({ ...unknown, mascotBodyColor: "#3366ff" })).toBe("#3366ff");
  });
});

describe("botAccentStyle", () => {
  it.each([
    ...MAUS_COLOR_NAMES.map((color) => ({ color, mascotBodyColor: undefined as string | undefined })),
    ...["#fff3a0", "#808080", "#ffffff", "#3366ff", "#000000", "#fa0", "#3366ff80"].map((mascotBodyColor) => ({ color: "green" as const, mascotBodyColor })),
  ])("always sets the fill and its ink together, reading at 4.5:1 ($color, $mascotBodyColor)", (bot) => {
    const style = accent(botAccentStyle(bot));
    expect(Object.keys(style).sort()).toEqual(["--bot-accent", "--bot-accent-ink"]);
    expect(style["--bot-accent"]).toMatch(/^#[0-9a-f]{6}$/i);
    expect(style["--bot-accent-ink"]).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrastRatio(style["--bot-accent"]!, style["--bot-accent-ink"]!)).toBeGreaterThanOrEqual(4.5);
  });

  it("gives a short or translucent tint the same pair as its #rrggbb form", () => {
    expect(botAccentStyle({ color: "green", mascotBodyColor: "#fa0" })).toEqual(botAccentStyle({ color: "green", mascotBodyColor: "#ffaa00" }));
    expect(botAccentStyle({ color: "green", mascotBodyColor: "#3366ff80" })).toEqual(botAccentStyle({ color: "green", mascotBodyColor: "#3366ff" }));
  });

  it("follows the skin for a mono mascot: its ink as the fill, the ground body text sits on as the ink", () => {
    expect(botAccentStyle({ color: "green", mascotBodyColor: "ink" })).toEqual({ "--bot-accent": "var(--color-ink)", "--bot-accent-ink": "var(--color-app)" });
  });

  it("sets nothing without a bot or for an unknown named colour, so readers fall back to the app's accent", () => {
    expect(botAccentStyle(undefined)).toBeUndefined();
    expect(botAccentStyle(unknown)).toBeUndefined();
  });

  it("is the only place that sets --bot-accent", () => {
    const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? sources(join(dir, entry.name)) : /\.(ts|tsx|css)$/.test(entry.name) && !entry.name.includes(".test.") ? [join(dir, entry.name)] : []);
    const setters = sources("src").filter((file) => /--bot-accent(-ink)?["']?\s*:/.test(readFileSync(file, "utf8")));
    expect(setters.map((file) => file.replaceAll("\\", "/"))).toEqual(["src/lib/bot-accent.ts"]);
  });
});
