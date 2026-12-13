import type { CSSProperties } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** A round jump button over the foot of a scroller; `up` and `label` point it at something above instead of the latest. */
export function JumpToLatestButton({ onClick, className, style, up = false, label }: { onClick: () => void; className?: string; style?: CSSProperties; up?: boolean; label?: string }) {
  return (
    <button
      onClick={onClick}
      type="button"
      aria-label={label ?? t("chat.jumpToLatestAria")}
      title={label ?? t("chat.jumpToLatest")}
      className={cn("chathead-glass animate-pop-in absolute left-1/2 z-10 flex size-7 -translate-x-1/2 items-center justify-center rounded-full text-ink touch:size-10", className)}
      style={style}
    >
      {up ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
    </button>
  );
}
