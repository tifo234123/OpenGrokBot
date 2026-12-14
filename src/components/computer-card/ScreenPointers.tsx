import { useRef, type CSSProperties } from "react";
import { botTravelMs, YOU_GLIDE_MS, type PcPointer, type PcPointers } from "@/lib/pc-screen";
import { t } from "@/lib/i18n";

const ARROW = "M1 1 L1 16.5 L4.8 12.9 L7.6 19 L10.2 17.8 L7.5 11.9 L12.6 11.9 Z";

const at = (pointer: PcPointer, ms: number) => ({ "--pc-x": pointer.x, "--pc-y": pointer.y, "--pc-travel": `${ms}ms` }) as CSSProperties;

/** The person's pointer and the bot's on a picture of the computer, each where it last was. */
export function ScreenPointers({ pointers }: { pointers: PcPointers }) {
  const lastBot = useRef<PcPointer | null>(null);
  const botMs = pointers.bot && lastBot.current !== pointers.bot ? botTravelMs(lastBot.current, pointers.bot) : 0;
  if (pointers.bot) lastBot.current = pointers.bot;
  return (
    <div className="pc-pointers" aria-hidden="true">
      {pointers.bot && (
        <span className="pc-pointer" data-pc-pointer="bot" style={at(pointers.bot, botMs)}>
          <svg width="14" height="20" viewBox="0 0 14 20" className="pc-pointer-arrow-bot"><path d={ARROW} /></svg>
          <span className="pc-pointer-dot" />
        </span>
      )}
      {pointers.you && (
        <span className="pc-pointer" data-pc-pointer="you" style={at(pointers.you, YOU_GLIDE_MS)}>
          <svg width="14" height="20" viewBox="0 0 14 20" className="pc-pointer-arrow-you"><path d={ARROW} /></svg>
          <span className="pc-pointer-label">{t("computer.pc.you")}</span>
        </span>
      )}
    </div>
  );
}
