import { useMemo, type CSSProperties } from "react";
import { botAccentPalette, botAccentStyle, SKIN_INK, type AccentBot } from "@/lib/bot-accent";
import { MAUS_COLORS } from "@/lib/mascot";
import { useColorUserBubbles } from "@/lib/user-bubble-preference";
import { paletteBubbleStyle } from "@/lib/user-bubble-tone";
import type { Bot } from "@/state/store";
import { CallButton } from "./CallView";

/** Undefined leaves the skin's own bubble: a mono mascot follows the skin, and an unknown colour has no tone. */
export function coloredBubbleStyle(bot: AccentBot, advanced: boolean): CSSProperties | undefined {
  const palette = advanced ? (MAUS_COLORS as Partial<Record<string, string>>)[bot.color] : botAccentPalette(bot);
  return palette && palette !== SKIN_INK ? paletteBubbleStyle(palette, { flat: !advanced }) : undefined;
}

export function useChatThreadLook(bot: AccentBot, advanced: boolean): { accent: CSSProperties | undefined; bubbleStyle: CSSProperties | undefined } {
  const colorMine = useColorUserBubbles();
  const accent = useMemo(() => botAccentStyle({ color: bot.color, mascotBodyColor: bot.mascotBodyColor }), [bot.color, bot.mascotBodyColor]);
  const bubbleStyle = useMemo(
    () => (colorMine ? coloredBubbleStyle({ color: bot.color, mascotBodyColor: bot.mascotBodyColor }, advanced) : undefined),
    [colorMine, bot.color, bot.mascotBodyColor, advanced],
  );
  return { accent, bubbleStyle };
}

export function ChatHeadCall({ bot }: { bot: Bot }) {
  return <span data-chathead-call className="flex"><CallButton bot={bot} placement="panel" /></span>;
}
