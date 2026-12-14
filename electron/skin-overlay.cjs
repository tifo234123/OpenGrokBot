// The native chrome CSS cannot reach (the Windows caption-button overlay accepts no alpha, so opaque hex).
// Keep in step with src/styles.css and src/lib/skins.ts.
"use strict";

const SKIN_CHROME = Object.freeze({
  midnight: Object.freeze({ color: "#121212", symbolColor: "#b5b5b5" }),
  atelier: Object.freeze({ color: "#f5f1eb", symbolColor: "#6b6559" }),
  foundry: Object.freeze({ color: "#100e0b", symbolColor: "#b0a696" }),
  lagoon: Object.freeze({ color: "#dfeceb", symbolColor: "#4d5c5b" }),
  graphite: Object.freeze({ color: "#111214", symbolColor: "#b3b8c2" }),
  linen: Object.freeze({ color: "#eceff3", symbolColor: "#59616c" }),
  dusk: Object.freeze({ color: "#121014", symbolColor: "#b9afbd" }),
  daylight: Object.freeze({ color: "#fcfcfc", symbolColor: "#575757" }),
  meadow: Object.freeze({ color: "#ffffff", symbolColor: "#4d5a52" }),
  pop: Object.freeze({ color: "#fdf5ea", symbolColor: "#3a322d" }),
  halloween: Object.freeze({ color: "#110d16", symbolColor: "#c2b3cc" }),
  diwali: Object.freeze({ color: "#100d1f", symbolColor: "#cdbfdc" }),
  aurora: Object.freeze({ color: "#0b0c0b", symbolColor: "#b4bab4" }),
  glass: Object.freeze({ color: "#161618", symbolColor: "#b8b8bd" }),
  carbon: Object.freeze({ color: "#222222", symbolColor: "#9a9a9a" }),
  onyx: Object.freeze({ color: "#0a0a0a", symbolColor: "#8f8f8f" }),
});

const DEFAULT_SKIN = "midnight";

function skinChrome(skin) {
  return Object.hasOwn(SKIN_CHROME, skin) ? SKIN_CHROME[skin] : SKIN_CHROME[DEFAULT_SKIN];
}

function isKnownSkin(skin) {
  return Object.hasOwn(SKIN_CHROME, skin);
}

/** A light skin: its page colour is nearer white than black. */
function skinIsLight(skin) {
  const hex = skinChrome(skin).color;
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 127.5;
}

/** The system material a skin lays under a transparent page, or null for an opaque window. Windows 11 draws acrylic,
 * macOS a vibrancy view; elsewhere the page paints its own stand-in. */
function skinMaterial(skin, platform) {
  if (skin !== "glass") return null;
  if (platform === "win32") return "acrylic";
  if (platform === "darwin") return "under-window";
  return null;
}

module.exports = { SKIN_CHROME, DEFAULT_SKIN, skinChrome, isKnownSkin, skinIsLight, skinMaterial };
