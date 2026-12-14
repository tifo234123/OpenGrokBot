import type { LocaleKey } from "@/locales";
import { GLOSS_BODY_IDS, type GlossBodyId } from "../../shared/gloss-bodies";
import { MAUS_COLORS, type MausColor } from "./mascot";
import { MASCOT_BODY_INK, mascotBodyColorSchema } from "../../shared/bot-avatar";

/** The shapes a new bot picks from, in the picker's order. */
export const LOOK_BODIES: readonly GlossBodyId[] = ["cursor", ...GLOSS_BODY_IDS];

export const PALETTE_IDS = ["mono", "brown", "red", "orange", "amber", "yellow", "green", "teal", "blue", "purple", "pink", "gray"] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];

/** `tint` is the avatar's body colour, saved as `mascotBodyColor`; `color` the bot colour its chat and sidebar wear.
 * `mono` saves `MASCOT_BODY_INK`, drawn in the skin's ink: black on a light skin and white on a dark one. */
export interface PaletteSwatch { id: PaletteId; tint: string; color: MausColor }

const FIXED: Record<Exclude<PaletteId, "mono">, Omit<PaletteSwatch, "id">> = {
  brown: { tint: "#8a5a3a", color: "coral" },
  red: { tint: "#e8384f", color: "red" },
  orange: { tint: "#f07030", color: "orange" },
  amber: { tint: "#f0a030", color: "orange" },
  yellow: { tint: "#f8d040", color: "yellow" },
  green: { tint: "#50c070", color: "green" },
  teal: { tint: "#50c0b0", color: "teal" },
  blue: { tint: "#3a80f0", color: "blue" },
  purple: { tint: "#9050f0", color: "purple" },
  pink: { tint: "#e84898", color: "pink" },
  gray: { tint: "#808080", color: "silver" },
};

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

export function isLightHex(hex: string): boolean {
  const [r, g, b] = channels(hex);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 140;
}

function skinInk(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--color-ink").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(ink)) return ink;
  return /^#[0-9a-f]{3}$/.test(ink) ? `#${ink.slice(1).replace(/./g, "$&$&")}` : undefined;
}

export function paletteSwatch(id: PaletteId): PaletteSwatch {
  return id === "mono" ? { id, tint: MASCOT_BODY_INK, color: "silver" } : { id, ...FIXED[id] };
}

/** A saved `mascotBodyColor` as a CSS colour: its hex, or the skin's ink for `MASCOT_BODY_INK`; undefined when the bot
 * has none, and its bot colour applies. */
export function bodyColorCss(value: unknown): string | undefined {
  const saved = mascotBodyColorSchema.safeParse(value).data;
  return saved === MASCOT_BODY_INK ? "var(--color-ink)" : saved;
}

/** The swatch a saved body colour came from, if it came from one. */
export function swatchForTint(tint: string | null | undefined): PaletteId | undefined {
  const value = tint?.toLowerCase();
  return PALETTE_IDS.find((id) => paletteSwatch(id).tint === value);
}

/** `ink`: the skin's ink as `#rrggbb`; a skin whose ink can't be read counts as a dark one. */
export function paletteLabel(id: PaletteId, ink: string | undefined = skinInk()): LocaleKey {
  if (id === "mono") return ink === undefined || isLightHex(ink) ? "mascotColor.white" : "mascotColor.black";
  return `mascotColor.${id}`;
}

/** The swatch a drafted look is ringed on: the one its body colour came from, else the one that wears its bot colour.
 * Undefined when the palette has neither: then no swatch is ringed and the look keeps its own colour. */
export function swatchForLook(look: { color: MausColor; bodyColor?: string }): PaletteId | undefined {
  if (look.bodyColor) return swatchForTint(look.bodyColor);
  return PALETTE_IDS.find((id) => id === look.color) ?? (look.color === "silver" ? "gray" : undefined);
}

const distance = (a: string, b: string) => channels(a).reduce((sum, value, index) => sum + (value - channels(b)[index]!) ** 2, 0);

/** The swatch a new bot's first colour opens on: the one of the same name, else the nearest tint. */
export function swatchForColor(color: MausColor): PaletteId {
  const named = PALETTE_IDS.find((id) => id === color);
  if (named) return named;
  if (color === "silver" || color === "chrome") return "gray";
  const target = MAUS_COLORS[color].toLowerCase();
  return PALETTE_IDS.filter((id) => id !== "mono").reduce((best, id) =>
    distance(FIXED[id as Exclude<PaletteId, "mono">].tint, target) < distance(FIXED[best as Exclude<PaletteId, "mono">].tint, target) ? id : best, "gray");
}
