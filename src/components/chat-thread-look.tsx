import { useMemo, type CSSProperties } from "react";
import { botAccentPalette, botAccentStyle, type AccentBot } from "@/lib/bot-accent";
import { useColorUserBubbles } from "@/lib/user-bubble-preference";
import { paletteBubbleStyle } from "@/lib/user-bubble-tone";
import type { Bot } from "@/state/store";
import { CallButton } from "./CallView";

/** The chat's `--bot-accent` and the person's bubble in the bot's colour: Simple mode's one flat tone, Advanced's
 * gradient, or none when the person turned coloured bubbles off. */
export function useChatThreadLook(bot: AccentBot, advanced: boolean): { accent: CSSProperties | undefined; bubbleStyle: CSSProperties | undefined } {
  const colorMine = useColorUserBubbles();
  const palette = botAccentPalette(bot);
  const accent = useMemo(() => botAccentStyle({ color: bot.color, mascotBodyColor: bot.mascotBodyColor }), [bot.color, bot.mascotBodyColor]);
  const bubbleStyle = useMemo(() => (colorMine ? paletteBubbleStyle(palette, { flat: !advanced }) : undefined), [colorMine, palette, advanced]);
  return { accent, bubbleStyle };
}

/** The call button in Simple mode's floating head. It answers no + menu request: the composer's own call button does. */
export function ChatHeadCall({ bot }: { bot: Bot }) {
  return <span data-chathead-call className="flex"><CallButton bot={bot} placement="panel" /></span>;
}
