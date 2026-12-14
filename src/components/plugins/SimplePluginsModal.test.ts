import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../styles/plugins.css"), "utf8").replace(/\r\n/g, "\n");
const rule = (selector: string) => css.match(new RegExp(`^${selector.replace(/[.[\]()"=]/g, "\\$&")} \\{([^}]*)\\}`, "m"))?.[1] ?? "";

describe("SimplePluginsModal motion", () => {
  it("pops the modal from 96% over a fading scrim in 200ms, and slides views in 240ms", () => {
    expect(css).toContain("--apps-move: cubic-bezier(0.22, 1, 0.36, 1);");
    expect(rule(".apps-scrim")).toContain("animation: apps-fade 200ms ease-out both;");
    expect(css).toContain("animation: apps-pop 200ms var(--apps-move) both;");
    expect(css).toContain("@keyframes apps-pop { from { opacity: 0; transform: scale(0.96); }");
    expect(css).toContain(".apps-view { animation: apps-push 240ms var(--apps-move) both; }");
  });

  it("fades the compact title in 300ms, row hover in 100ms and the connect card's states in 180ms", () => {
    expect(css).toContain(".apps-compact-title { opacity: 0; transition: opacity 300ms ease; }");
    expect(rule(".apps-row")).toContain("transition: background-color 100ms ease-out;");
    expect(css).toContain(".connect-card-state { animation: apps-fade 180ms ease-out both; }");
  });

  it("stills every animation and transition under reduced motion", () => {
    expect(css).toContain(":root[data-reduced-motion=\"true\"] :is(.apps-scrim, .apps-modal, .apps-view, .connect-card-state) { animation: none; }");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n {2}\.apps-scrim, \.apps-modal, \.apps-view, \.connect-card-state \{ animation: none; \}/);
  });
});
