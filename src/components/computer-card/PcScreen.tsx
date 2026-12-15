import { Maximize2, Monitor } from "lucide-react";
import type { CSSProperties } from "react";
import { botAccentStyle } from "@/lib/bot-accent";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { pointerTone, type PcPointers } from "@/lib/pc-screen";
import type { PcLook } from "./BotPointer";
import { ScreenMarks } from "./ScreenMarks";
import { ScreenPointers } from "./ScreenPointers";

export type { PcLook };

/** A picture of the bot's computer with both pointers and the bot's marks on it; with `onOpen` the whole picture opens
 * the full view. `compact` (the panel's thumbnail) keeps the pointers' arrows and the bot's mascot only. */
export function PcScreen({ frame, pointers, look, onOpen, openLabel, pill = false, compact = false, className }: {
  frame: string | null;
  pointers: PcPointers;
  look: PcLook;
  onOpen?: (from: DOMRect) => void;
  openLabel?: string;
  /** The "Open" pill on hover, as on the panel's thumbnail. */
  pill?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const body = (
    <>
      {frame ? <img src={frame} alt="" draggable={false} className="pc-screen-img" /> : <Monitor size={14} aria-hidden="true" className="pc-screen-empty" />}
      {frame && pointers.marks?.length ? <ScreenMarks marks={pointers.marks} color={pointerTone(look).fill} compact={compact} /> : null}
      {frame && <ScreenPointers you={pointers.you} bots={[{ id: "bot", look, pointer: pointers.bot }]} compact={compact} />}
      {frame && !compact && pointers.bot?.say && <span role="status" className="sr-only">{pointers.bot.say}</span>}
      {pill && onOpen && (
        <span className="pc-open-pill" aria-hidden="true"><Maximize2 size={13} />{t("computer.open")}</span>
      )}
    </>
  );
  const style = botAccentStyle(look) as CSSProperties;
  return onOpen ? (
    <button type="button" data-pc-screen="" aria-label={openLabel} style={style} className={cn("pc-screen group", className)}
      onClick={(event) => onOpen(event.currentTarget.getBoundingClientRect())}>{body}</button>
  ) : (
    <div data-pc-screen="" style={style} className={cn("pc-screen", className)}>{body}</div>
  );
}
