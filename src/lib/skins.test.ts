import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { SKINS, SKIN_IDS, DEFAULT_SKIN_CHOICE, PRIOR_INSTALL_SKIN, REFERENCE_SKINS, THEME_SKINS, resolveSkin } from "./skins";
import en from "@/locales/en.json";

const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../styles.css"),
  "utf8",
);

const blocks = new Set(
  [...css.matchAll(/\[data-skin="([a-z-]+)"\]/g)].map(([, id]) => id),
);

describe("skins", () => {
  it("gives every registered skin a stylesheet block", () => {
    for (const id of SKIN_IDS) expect(blocks).toContain(id);
  });

  it("gives every skin a tagline in the catalog", () => {
    expect(SKINS.map((skin) => `skins.tagline.${skin.id}`).filter((key) => !Object.hasOwn(en, key))).toEqual([]);
  });

  it("registers every stylesheet block", () => {
    for (const id of blocks) expect(SKIN_IDS).toContain(id as (typeof SKIN_IDS)[number]);
  });

  it("defines the same tokens in every skin", () => {
    const tokensOf = (id: string) => {
      const body = css.match(new RegExp(`\\[data-skin="${id}"\\]\\s*\\{([^}]*)\\}`))?.[1] ?? "";
      return new Set([...body.matchAll(/(--[\w-]+)\s*:/g)].map(([, name]) => name));
    };
    const reference = tokensOf(PRIOR_INSTALL_SKIN);
    expect(reference.size).toBeGreaterThan(15);
    expect(reference).toContain("--color-composer-ring");
    for (const id of SKIN_IDS) {
      expect([...reference].filter((t) => !tokensOf(id).has(t)), id).toEqual([]);
    }
  });

  it("tints a hovered menu row with ink at 6% in Midnight and Daylight, and with raised at 70% in every other skin", () => {
    for (const id of SKIN_IDS) {
      const body = css.match(new RegExp(`\\[data-skin="${id}"\\]\\s*\\{([^}]*)\\}`))?.[1] ?? "";
      const token = (name: string) => body.match(new RegExp(`(?:^|\\s)${name}:\\s*([^;]+);`))?.[1]?.trim();
      const expected = id === "midnight" || id === "daylight"
        ? `${token("--color-ink")}0f`
        : "color-mix(in srgb, var(--color-raised) 70%, transparent)";
      expect(token("--color-menu-hover"), id).toBe(expected);
    }
  });

  it("selects a code-only light or dark palette in every nearest skin", () => {
    for (const id of SKIN_IDS) {
      const body = css.match(new RegExp(`\\[data-skin="${id}"\\]\\s*\\{([^}]*)\\}`))?.[1] ?? "";
      const scheme = ["atelier", "lagoon", "linen", "daylight", "meadow", "pop"].includes(id) ? "light" : "dark";
      expect(body).toContain(`--code-color-scheme: ${scheme};`);
    }
    expect(css).toMatch(/\.chat-md \.shiki\s*\{\s*color-scheme:\s*var\(--code-color-scheme\);\s*\}/);
    expect(css).toMatch(/@supports \(-webkit-touch-callout: none\) \{\s*html\s*\{\s*background-color:\s*var\(--color-app\);\s*color-scheme:\s*var\(--code-color-scheme\);\s*\}\s*\}/);
  });

  it("adds Meadow without moving or replacing the original eight", () => {
    expect(SKIN_IDS).toContain("meadow");
    expect(SKIN_IDS.slice(0, 8)).toEqual([
      "midnight", "atelier", "foundry", "lagoon", "graphite", "linen", "dusk", "daylight",
    ]);
    expect(PRIOR_INSTALL_SKIN).toBe("midnight");
  });

  it("opens a new install in Carbon, and follows the computer between Daylight and Midnight once asked to", () => {
    expect(DEFAULT_SKIN_CHOICE).toBe("carbon");
    expect(THEME_SKINS).toEqual({ light: "daylight", dark: "midnight" });
    expect(resolveSkin("system", false)).toBe("daylight");
    expect(resolveSkin("system", true)).toBe("midnight");
    expect(resolveSkin("meadow", true)).toBe("meadow");
  });

  it("keeps Meadow's own bubble light, in the page's ink", () => {
    expect(css).not.toMatch(/@scope \(\[data-skin="meadow"\]\) to \(\[data-skin\]\)\s*\{\s*\.bg-bubble-user\s*\{/);
    expect(css).toMatch(/\[data-skin="meadow"\] \{[^}]*--color-bubble-user-ink: #0f1a13;/);
  });

  it("adds Pop after Meadow with its own inverted bubble and sticker scope", () => {
    expect(SKIN_IDS.slice(0, 9)).toEqual([
      "midnight", "atelier", "foundry", "lagoon", "graphite", "linen", "dusk", "daylight", "meadow",
    ]);
    expect(SKIN_IDS[9]).toBe("pop");
    expect(css).toMatch(/@scope \(\[data-skin="pop"\]\) to \(\[data-skin\]\)\s*\{\s*\.bg-bubble-user\s*\{/);
    expect(css).toMatch(/@scope \(\[data-skin="pop"\]:not\(\[data-skin-preview\]\)\) to \(\[data-skin\]\)/);
  });

  it.each([["halloween", "Halloween"], ["diwali", "Diwali"]] as const)(
    "adds the %s festival skin after Pop, with its atmosphere kept off the picker miniature",
    (id, name) => {
      expect(SKIN_IDS.slice(10, 12)).toEqual(["halloween", "diwali"]);
      expect(SKINS.find((s) => s.id === id)?.name).toBe(name);
      expect(css).toMatch(new RegExp(`@scope \\(\\[data-skin="${id}"\\]:not\\(\\[data-skin-preview\\]\\)\\) to \\(\\[data-skin\\]\\)\\s*\\{\\s*main\\.bg-app\\s*\\{`));
      expect(css).toMatch(new RegExp(`@media \\(prefers-reduced-motion: reduce\\)\\s*\\{\\s*\\[data-skin="${id}"\\] main\\.bg-app::before`));
    },
  );

  it("adds Aurora before Glass, dark, with its light field kept off the picker miniature", () => {
    expect(SKIN_IDS.at(-4)).toBe("aurora");
    expect(SKINS.find((s) => s.id === "aurora")?.name).toBe("Aurora");
    expect(css).toMatch(/\[data-skin="aurora"\] \{[^}]*--code-color-scheme: dark;/);
    expect(css).toMatch(/@scope \(\[data-skin="aurora"\]:not\(\[data-skin-preview\]\)\) to \(\[data-skin\]\)\s*\{\s*main\.bg-app\s*\{/);
  });

  it("adds Glass after Aurora, dark, rounded, with its stand-in wallpaper dropped over the system's material", () => {
    expect(SKIN_IDS.at(-3)).toBe("glass");
    expect(SKINS.find((s) => s.id === "glass")?.name).toBe("Glass");
    expect(css).toMatch(/\[data-skin="glass"\] \{[^}]*--code-color-scheme: dark;[^}]*--radius-menu: 24px;/);
    expect(css).toMatch(/:root\[data-skin="glass"\]:not\(\[data-native-glass\]\) body \{[^}]*background-image:/);
    expect(css).toMatch(/:root\[data-skin="glass"\]\[data-native-glass\] body \{\s*background: transparent;/);
  });

  const token = (id: string, name: string) =>
    css.match(new RegExp(`\\[data-skin="${id}"\\]\\s*\\{([^}]*)\\}`))?.[1]?.match(new RegExp(`(?:^|\\s)${name}:\\s*([^;]+);`))?.[1]?.trim();

  it("adds Carbon and Onyx last, the two looks measured from the reference app", () => {
    expect(SKIN_IDS.slice(-2)).toEqual(["carbon", "onyx"]);
    expect(SKINS.slice(-2).map((s) => s.name)).toEqual(["Carbon", "Onyx"]);
    expect(REFERENCE_SKINS).toEqual(["carbon", "onyx"]);
  });

  it.each([
    ["--color-app", "#222222"], ["--color-panel", "#131313"], ["--color-edge", "#1a1a17"], ["--color-raised", "#252427"],
    ["--color-card", "#303030"], ["--color-ink", "#f2f2f2"], ["--color-ink-secondary", "#9a9a9a"], ["--color-bubble-user", "#ebebe6"],
    ["--color-bubble-user-ink", "#1a1a1a"], ["--color-composer", "#262626"], ["--color-composer-ring", "#2e2e2e"],
    ["--color-inset", "#252525"], ["--color-scrollbar", "#4a4a4a"], ["--color-accent", "#3b82f6"], ["--color-success", "#22c55e"],
    ["--look-search", "#252525"], ["--look-search-line", "#2f2f2f"], ["--look-search-ink", "#8a8a8a"], ["--look-row-name", "#f2f2f2"],
    ["--look-row-time", "#8c8c8c"], ["--look-row-preview", "#9a9a9a"], ["--look-row-selected", "#252427"], ["--look-header-line", "#2a2a2a"],
    ["--look-header-icon", "#8a8a8a"], ["--look-bubble-radius", "14px"], ["--look-meta-ink", "#8c8c8c"], ["--look-status-ink", "#767676"],
    ["--look-composer-plus", "#3a3a3a"], ["--look-composer-plus-ink", "#7c7b80"], ["--look-placeholder", "#7c7b80"], ["--look-mic", "#f4f3f8"],
    ["--look-mic-ink", "#000000"], ["--look-initials", "#252522"], ["--look-unread", "#3b82f6"], ["--look-online", "#22c55e"],
    ["--look-computer-card", "#303030"], ["--look-badge", "#4a3a28"], ["--look-badge-ink", "#e8a33d"], ["--look-take-over", "#f0f0f0"],
    ["--look-take-over-ink", "#1a1a1a"], ["--look-done", "#3a3a3a"], ["--look-done-ink", "#f2f2f2"], ["--look-pointer-label", "#1f1f1f"],
  ])("paints Carbon's %s %s", (name, value) => {
    expect(token("carbon", name)).toBe(value);
  });

  it.each([
    ["--color-app", "#0a0a0a"], ["--color-panel", "#111111"], ["--color-edge", "#1a1a1a"], ["--color-menu", "#171717"],
    ["--color-control", "#262626"], ["--color-card", "#212121"], ["--color-ink", "#f2f2f2"], ["--color-bubble-user", "#505050"],
    ["--color-bubble-user-ink", "#ffffff"], ["--color-composer", "#282828"], ["--color-composer-ring", "#333333"],
    ["--color-success", "#34c77b"], ["--color-danger", "#f0506e"], ["--color-scrollbar", "#363634"],
    ["--look-search", "#171717"], ["--look-search-line", "#2a2a2a"], ["--look-row-time", "#8a8a8a"], ["--look-row-preview", "#8a8a8a"],
    ["--look-header-line", "#1a1a1a"], ["--look-bubble-radius", "20px"], ["--look-composer-plus", "#353535"],
    ["--look-composer-plus-ink", "#a1a1a1"], ["--look-placeholder", "#6a6a6a"], ["--look-code", "#2a2a2a"], ["--look-code-ink", "#d0d0d0"],
    ["--look-jump", "#282828"], ["--look-profile", "#050505"], ["--look-tab-pill", "#1f1f1f"], ["--look-sheet-line", "#2a2a2a"],
    ["--look-scrim", "rgb(0 0 0 / 0.65)"],
  ])("paints Onyx's %s %s", (name, value) => {
    expect(token("onyx", name)).toBe(value);
  });

  it("keeps the measured sizes to Simple mode under Carbon and Onyx", () => {
    const sizes = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../styles/grok-skins.css"), "utf8");
    expect(css).toContain('@import "./styles/grok-skins.css";');
    const roots = [...sizes.matchAll(/^\s*(:root[^{]*)\{/gm)].map(([, selector]) => selector.trim());
    expect(roots).toEqual([
      ':root:is([data-skin="carbon"], [data-skin="onyx"])[data-interface="simple"]',
      ':root:is([data-skin="carbon"], [data-skin="onyx"])[data-interface="simple"]',
    ]);
    for (const literal of ["height: 55px;", "zoom: calc(30 / 36);", "width: 252px;", "height: 31px;", "height: 43px;", "zoom: calc(16 / 48);",
      "padding: 9px 12px;", "line-height: 20px;", "margin-top: -10px;", "width: 26px;", "width: 27px;", "width: 24px;", "transition: background-color 120ms ease-out;"]) {
      expect(sizes).toContain(literal);
    }
  });

  it("describes each skin exactly once", () => {
    expect(SKINS.map((s) => s.id).sort()).toEqual([...SKIN_IDS].sort());
    for (const skin of SKINS) {
      expect(skin.name.length).toBeGreaterThan(0);
      expect(skin.tagline.length).toBeGreaterThan(0);
    }
  });
});
