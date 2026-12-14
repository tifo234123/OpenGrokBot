import type { CSSProperties } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** A round jump button over the foot of a scroller; `up` and `label` point it at something above instead of the latest.
 * `compact`: Simple mode's chat draws it as a 26px solid circle with a chevron. */
export function JumpToLatestButton({ onClick, className, style, up = false, label, compact = false }: { onClick: () => void; className?: string; style?: CSSProperties; up?: boolean; label?: string; compact?: boolean }) {
  const Glyph = compact ? (up ? ChevronUp : ChevronDown) : up ? ArrowUp : ArrowDown;
  return (
    <button
      onClick={onClick}
      type="button"
      aria-label={label ?? t("chat.jumpToLatestAria")}
      title={label ?? t("chat.jumpToLatest")}
      className={cn(
        "animate-pop-in absolute left-1/2 z-10 flex -translate-x-1/2 items-center justify-center rounded-full text-ink",
        compact
          ? "size-[26px] border border-hairline bg-card shadow-[0_2px_8px_rgb(0_0_0/0.4)] hover:bg-control touch:size-10"
          : "size-9 border border-hairline/40 bg-raised shadow-lg hover:bg-raised-hover",
        className,
      )}
      style={style}
    >
      <Glyph size={compact ? 14 : 18} strokeWidth={compact ? 2.25 : 2} aria-hidden="true" />
    </button>
  );
}
