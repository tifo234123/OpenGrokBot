import type { CSSProperties } from "react";

import { MAUS_COLORS } from "@/lib/mascot";
import type { Bot } from "@/state/store";

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `--bot-accent` for what the bot panel tints in the bot's colour: its own body colour when that is a hex colour,
 * else its named colour; a grey bot, or a colour name this app does not know, keeps the app's accent. */
export function botAccentStyle(bot: Pick<Bot, "color" | "mascotBodyColor">): CSSProperties {
  if (bot.mascotBodyColor && HEX.test(bot.mascotBodyColor)) return { "--bot-accent": bot.mascotBodyColor } as CSSProperties;
  if (bot.color === "silver" || bot.color === "chrome") return {};
  const named = (MAUS_COLORS as Record<string, string | undefined>)[bot.color];
  return named ? { "--bot-accent": named } as CSSProperties : {};
}
