import type { CSSProperties } from "react";
import { MAUS_COLORS, type MausColor } from "./mascot";
import { paletteTone } from "./user-bubble-tone";

export type AccentBot = { color: MausColor; mascotBodyColor?: string | null };

/** A mono mascot's body colour: it follows the skin's ink instead of holding a colour of its own. */
export const SKIN_INK = "ink";

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function sixDigitHex(value: string): string | undefined {
  const digits = HEX.exec(value.trim())?.[1];
  if (!digits) return undefined;
  return digits.length === 3 ? `#${[...digits].map((digit) => digit + digit).join("")}` : `#${digits.slice(0, 6)}`;
}

/**
 * The bot's own colour: its mascot's body tint as `#rrggbb` (a short hex widened, an alpha dropped), `SKIN_INK` for a
 * mono mascot, else its named colour. Undefined when it names a colour this build does not know.
 */
export function botAccentPalette(bot: AccentBot): string | undefined {
  const body = bot.mascotBodyColor?.trim();
  if (body?.toLowerCase() === SKIN_INK) return SKIN_INK;
  return (body && sixDigitHex(body)) || (MAUS_COLORS as Partial<Record<string, string>>)[bot.color];
}

/**
 * `--bot-accent` (a fill in the bot's colour) and `--bot-accent-ink` (text or a glyph on it), which clear 4.5:1 for
 * any bot colour. Spread it on the root of anything one bot owns: the chat, its panel, a portal, its call. Readers
 * write `var(--bot-accent, var(--color-accent))`, so outside such a root, and for a bot whose colour is unknown, the
 * app's accent shows instead.
 */
export function botAccentStyle(bot: AccentBot | undefined): CSSProperties | undefined {
  const palette = bot && botAccentPalette(bot);
  if (!palette) return undefined;
  if (palette === SKIN_INK) return { "--bot-accent": "var(--color-ink)", "--bot-accent-ink": "var(--color-app)" } as CSSProperties;
  const { background, ink } = paletteTone(palette);
  return { "--bot-accent": background, "--bot-accent-ink": ink } as CSSProperties;
}
