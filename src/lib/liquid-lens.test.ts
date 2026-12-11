// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { ensureLiquidLens } from "./liquid-lens";

afterEach(() => {
  document.getElementById("omb-liquid-lens")?.closest("svg")?.remove();
});

describe("ensureLiquidLens", () => {
  it("puts one displacement filter named omb-liquid-lens into the page, however often it is called", () => {
    ensureLiquidLens();
    ensureLiquidLens();
    const filters = document.querySelectorAll("filter#omb-liquid-lens");
    expect(filters).toHaveLength(1);
    expect(filters[0].querySelector("feDisplacementMap")).not.toBeNull();
  });

  it("draws its map from primitives, since Chromium leaves an feImage blank inside a backdrop-filter", () => {
    ensureLiquidLens();
    expect(document.querySelector("filter#omb-liquid-lens feImage")).toBeNull();
  });
});
