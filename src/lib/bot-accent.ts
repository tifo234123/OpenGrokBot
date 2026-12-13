import type { CSSProperties } from "react";
import { MAUS_COLORS, type MausColor } from "./mascot";
import { paletteTone } from "./user-bubble-tone";

export type AccentBot = { color: MausColor; mascotBodyColor?: string | null };

const HEX = /^#[0-9a-f]{6}$/i;

/** The bot's own colour as `#rrggbb`: its mascot's body tint when it has one, else its named colour. */
export function botAccentPalette(bot: AccentBot): string {
  return bot.mascotBodyColor && HEX.test(bot.mascotBodyColor) ? bot.mascotBodyColor : MAUS_COLORS[bot.color];
}

/**
 * The only source of `--bot-accent` (a fill in the bot's colour) and `--bot-accent-ink` (text or a glyph on it), which
 * clear 4.5:1 for any bot colour. Spread it on the root of anything one bot owns: the chat, its panel, a portal, its
 * call. Readers write `var(--bot-accent, var(--color-accent))`, so outside such a root the app's accent shows instead.
 */
export function botAccentStyle(bot: AccentBot | undefined): CSSProperties | undefined {
  if (!bot) return undefined;
  const { background, ink } = paletteTone(botAccentPalette(bot));
  return { "--bot-accent": background, "--bot-accent-ink": ink } as CSSProperties;
}
