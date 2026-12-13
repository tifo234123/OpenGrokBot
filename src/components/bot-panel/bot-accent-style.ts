import type { CSSProperties } from "react";

import { MAUS_COLORS } from "@/lib/mascot";
import type { Bot } from "@/state/store";

/** `--bot-accent` for what the bot panel tints in the bot's colour: its own body colour when it has one, else its
 * colour; a grey bot keeps the app's accent. */
export function botAccentStyle(bot: Pick<Bot, "color" | "mascotBodyColor">): CSSProperties {
  if (bot.mascotBodyColor) return { "--bot-accent": bot.mascotBodyColor } as CSSProperties;
  if (bot.color === "silver" || bot.color === "chrome") return {};
  return { "--bot-accent": MAUS_COLORS[bot.color] } as CSSProperties;
}
