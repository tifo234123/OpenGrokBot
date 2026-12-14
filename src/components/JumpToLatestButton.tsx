import type { CSSProperties } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** A round jump button over the foot of a scroller; `up` and `label` point it at something above instead of the latest.
 * `glass`: Simple mode's chat draws it as a small glass circle. */
export function JumpToLatestButton({ onClick, className, style, up = false, label, glass = false }: { onClick: () => void; className?: string; style?: CSSProperties; up?: boolean; label?: string; glass?: boolean }) {
  const Glyph = glass ? (up ? ChevronUp : ChevronDown) : up ? ArrowUp : ArrowDown;
  return (
    <button
      onClick={onClick}
      type="button"
      aria-label={label ?? t("chat.jumpToLatestAria")}
      title={label ?? t("chat.jumpToLatest")}
      className={cn(
        "animate-pop-in absolute left-1/2 z-10 flex -translate-x-1/2 items-center justify-center rounded-full text-ink",
        glass ? "chathead-glass size-7 touch:size-10" : "size-9 border border-hairline/40 bg-raised shadow-lg hover:bg-raised-hover",
        className,
      )}
      style={style}
    >
      <Glyph size={glass ? 14 : 18} aria-hidden="true" />
    </button>
  );
}
