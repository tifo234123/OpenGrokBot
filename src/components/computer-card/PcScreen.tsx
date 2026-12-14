import { Maximize2, Monitor } from "lucide-react";
import type { CSSProperties } from "react";
import { botAccentStyle, type AccentBot } from "@/lib/bot-accent";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { PcPointers } from "@/lib/pc-screen";
import { ScreenPointers } from "./ScreenPointers";

export type PcLook = AccentBot;

/** A picture of the bot's computer with both pointers on it; with `onOpen` the whole picture opens the full view. */
export function PcScreen({ frame, pointers, look, onOpen, openLabel, pill = false, className }: {
  frame: string | null;
  pointers: PcPointers;
  look: PcLook;
  onOpen?: (from: DOMRect) => void;
  openLabel?: string;
  /** The "Open" pill on hover, as on the panel's thumbnail. */
  pill?: boolean;
  className?: string;
}) {
  const body = (
    <>
      {frame ? <img src={frame} alt="" draggable={false} className="pc-screen-img" /> : <Monitor size={14} aria-hidden="true" className="pc-screen-empty" />}
      {frame && <ScreenPointers pointers={pointers} />}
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
