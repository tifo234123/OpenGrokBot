import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/color-contrast";
import { SKIN_IDS } from "@/lib/skins";
import { ATTACH_PLATES, attachPlateStyle } from "./composer-attach";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../styles.css"), "utf8");

describe("the attach rows' plates", () => {
  it("draws every glyph at 4.5:1 or better on its plate in every skin", () => {
    expect(Object.values(ATTACH_PLATES)).toEqual(["green", "silver", "yellow", "blue"]);
    expect(SKIN_IDS.length).toBeGreaterThanOrEqual(14);
    for (const skin of SKIN_IDS) {
      const body = css.match(new RegExp(`\\[data-skin="${skin}"\\]\\s*\\{([^}]*)\\}`))?.[1] ?? "";
      const resolve = (value: string | undefined) => {
        const token = value?.match(/^var\((--[\w-]+)\)$/)?.[1];
        return token ? body.match(new RegExp(`(?:^|\\s)${token}:\\s*(#[0-9a-fA-F]{6});`))?.[1] ?? "" : "";
      };
      for (const color of Object.values(ATTACH_PLATES)) {
        const style = attachPlateStyle(color);
        expect(style.backgroundColor, `${skin} ${color}`).toBe(`var(--identity-${color})`);
        expect(contrastRatio(resolve(style.color), resolve(style.backgroundColor as string)), `${skin} ${color}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
