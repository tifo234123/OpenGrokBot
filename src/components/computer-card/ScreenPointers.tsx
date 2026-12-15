import { YOU_GLIDE_MS, type PcPointer } from "@/lib/pc-screen";
import { t } from "@/lib/i18n";
import { BotPointer, POINTER_ARROW, pointerFlip, pointerPlace, type PcLook } from "./BotPointer";

export interface BotOnScreen { id: string; look: PcLook; pointer: PcPointer | null }

/** The person's pointer and each bot's on a picture of the computer, each where it last was. `compact` (a thumbnail)
 * drops the names and words. */
export function ScreenPointers({ you, bots, compact = false }: { you: PcPointer | null; bots: readonly BotOnScreen[]; compact?: boolean }) {
  return (
    <div className="pc-pointers" aria-hidden="true">
      {bots.map((bot) => bot.pointer && <BotPointer key={bot.id} look={bot.look} pointer={bot.pointer} compact={compact} />)}
      {you && (
        <span className="pc-pointer pc-pointer-you" data-pc-pointer="you" data-compact={compact || undefined} {...pointerFlip(you)} style={pointerPlace(you, YOU_GLIDE_MS)}>
          <svg width="14" height="20" viewBox="0 0 14 20" className="pc-pointer-arrow-you"><path d={POINTER_ARROW} /></svg>
          {!compact && <span className="pc-pointer-label">{t("computer.pc.you")}</span>}
        </span>
      )}
    </div>
  );
}
