import { describe, expect, it } from "vitest";
import { GLOSS_BODIES } from "../../shared/gloss-bodies";
import { glossTones } from "./GlossAvatar";

describe("glossTones", () => {
  it("keeps a body's own palette when it has no colour of its own", () => {
    expect(glossTones(GLOSS_BODIES.pebble)).toEqual({ light: "#9BEBC6", deep: "#1E8A60", ink: "#0B2219", key: "9BEBC61E8A60" });
  });

  it("lights a custom colour toward white and gives it a dark face", () => {
    expect(glossTones(GLOSS_BODIES.pebble, "#808080")).toEqual({ light: "#b9b9b9", deep: "#808080", ink: "#111113", key: "b9b9b9808080" });
  });

  it("gives a near-black custom colour a light face and a weaker highlight", () => {
    expect(glossTones(GLOSS_BODIES.pebble, "#101010")).toEqual({ light: "#454545", deep: "#101010", ink: "#ffffff", key: "454545101010" });
    expect(glossTones(GLOSS_BODIES.pebble, "#101010", "black").ink, "a face colour the bot chose still wins").toBe("#000000");
  });

  it("draws the skin's ink from the skin, with the app's ground for a face", () => {
    expect(glossTones(GLOSS_BODIES.pebble, "ink")).toEqual({
      light: "var(--color-ink)", deep: "color-mix(in srgb, var(--color-ink) 76%, var(--color-app))", ink: "var(--color-app)", key: "ink",
    });
  });
});
