import { describe, expect, it } from "vitest";
import { LOOK_BODIES, PALETTE_IDS, paletteLabel, paletteSwatch, swatchForColor, swatchForLook, swatchForTint } from "./bot-look";

describe("bot look", () => {
  it("offers thirteen shapes and twelve colours", () => {
    expect(LOOK_BODIES).toHaveLength(13);
    expect(new Set(LOOK_BODIES).size).toBe(13);
    expect(PALETTE_IDS).toHaveLength(12);
  });

  it("saves the first swatch as the skin's ink and names it white on a dark skin, black on a light one", () => {
    expect(paletteSwatch("mono")).toEqual({ id: "mono", tint: "ink", color: "silver" });
    expect(paletteLabel("mono", "#f5f5f5")).toBe("mascotColor.white");
    expect(paletteLabel("mono", "#1a1a18")).toBe("mascotColor.black");
    expect(paletteSwatch("amber")).toEqual({ id: "amber", tint: "#f0a030", color: "orange" });
  });

  it("opens every bot colour on a swatch, the one that names it where there is one", () => {
    expect(swatchForColor("green")).toBe("green");
    expect(swatchForColor("orange")).toBe("orange");
    expect(swatchForColor("cyan")).toBe("blue");
    expect(swatchForColor("coral")).toBe("orange");
    expect(swatchForColor("chrome")).toBe("gray");
    expect(swatchForTint("#F0A030")).toBe("amber");
    expect(swatchForTint("ink")).toBe("mono");
    expect(swatchForTint("#123456")).toBeUndefined();
  });

  it("rings a drafted look on the swatch that wears its colour, and on none when the palette has no such colour", () => {
    expect(swatchForLook({ color: "teal" })).toBe("teal");
    expect(swatchForLook({ color: "silver" })).toBe("gray");
    expect(swatchForLook({ color: "orange", bodyColor: "#F0A030" })).toBe("amber");
    expect(swatchForLook({ color: "coral" })).toBeUndefined();
    expect(swatchForLook({ color: "cyan" })).toBeUndefined();
    expect(swatchForLook({ color: "chrome" })).toBeUndefined();
    expect(swatchForLook({ color: "green", bodyColor: "#123456" })).toBeUndefined();
  });
});
