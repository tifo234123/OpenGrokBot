import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { MausColor } from "@/lib/mascot";
import type { CallLine } from "@/lib/call-transcript";
import { userBubbleStyle } from "@/lib/user-bubble-tone";

const BUBBLE = "call-line max-w-[85%] rounded-2xl px-3 py-1.5 text-[13px] leading-[18px] [overflow-wrap:anywhere]";

function Bubble({ who, text, botName, tint, live }: { who: CallLine["who"]; text: string; botName: string; tint?: MausColor; live?: boolean }) {
  const mine = who === "you";
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <p
        dir="auto"
        data-call-line={who}
        className={cn(
          BUBBLE,
          mine ? (tint ? "text-ink" : "bg-accent text-accent-ink") : "bg-ink/[0.06] text-ink",
          !live && "line-clamp-3",
          live && "opacity-80",
        )}
        style={mine && tint ? userBubbleStyle(tint, { flat: true }) : undefined}
      >
        <span className="sr-only">{mine ? t("call.card.you") : botName}: </span>
        <span data-call-words={live || undefined}>{text}</span>
      </p>
    </div>
  );
}

/** What was said on the call, newest at the bottom: the person's lines in the bot's colour, the bot's in grey. `live` is
 * the person's words while they are still talking; `hint` stands in its place before they start. */
export function CallTranscript({ lines, live, hint, botName, tint, showLines }: {
  lines: readonly CallLine[];
  live: string;
  hint: string;
  botName: string;
  tint?: MausColor;
  showLines: boolean;
}) {
  const shown = showLines ? lines : [];
  if (!shown.length && !live && !hint) return null;
  return (
    <div data-call-transcript className="mt-2 flex flex-col gap-1.5">
      {shown.map((line) => <Bubble key={line.id} who={line.who} text={line.text} botName={botName} tint={tint} />)}
      {live
        ? <Bubble who="you" text={live} botName={botName} tint={tint} live />
        : hint && <p data-call-words className="truncate px-1 text-[12px] leading-4 text-ink-tertiary">{hint}</p>}
    </div>
  );
}
