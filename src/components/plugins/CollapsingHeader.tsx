import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { ChevronLeft, X } from "lucide-react";
import { t } from "@/lib/i18n";

/** True once `title` has scrolled up out of `scroller`. */
export function useScrolledPast(scroller: RefObject<HTMLElement | null>, title: RefObject<HTMLElement | null>): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const root = scroller.current;
    const target = title.current;
    if (!root || !target) return;
    const check = () => setPast(target.getBoundingClientRect().bottom <= root.getBoundingClientRect().top);
    check();
    root.addEventListener("scroll", check, { passive: true });
    return () => root.removeEventListener("scroll", check);
  }, [scroller, title]);
  return past;
}

/** The modal's top bar: back at the start, close at the end, and in between a short title that fades in, with a line
 * under the bar, once the view's large title has scrolled away. */
export function CollapsingHeader({ back, compactTitle, collapsed, centredTitle, onClose }: {
  back?: { label: string; onClick: () => void };
  compactTitle: string;
  collapsed: boolean;
  /** Shown from the start, as the tools list does. */
  centredTitle?: boolean;
  onClose: () => void;
}) {
  return (
    <div data-apps-header="" data-collapsed={collapsed || centredTitle ? "" : undefined} className="relative flex h-14 shrink-0 items-center gap-2 px-4">
      {back ? (
        <button type="button" data-apps-back="" onClick={back.onClick} aria-label={back.label ? undefined : t("apps.simple.back")}
          className="relative z-10 inline-flex h-8 min-w-0 items-center gap-1 rounded-full pe-2 ps-1 text-[15px] leading-5 text-ink-secondary transition-colors duration-100 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
          <ChevronLeft size={18} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
          <span className="truncate">{back.label}</span>
        </button>
      ) : <span />}
      <div aria-hidden={!(collapsed || centredTitle)} className="apps-compact-title pointer-events-none absolute inset-x-24 truncate text-center text-[15px] font-medium leading-5 text-ink">{compactTitle}</div>
      <button type="button" data-tour="apps-close" onClick={onClose} aria-label={t("connectors.closeAria")}
        className="relative z-10 ms-auto flex size-8 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-100 hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
        <X size={18} aria-hidden="true" />
      </button>
      <div aria-hidden="true" className="apps-header-line absolute inset-x-0 bottom-0 h-px bg-ink/[0.09]" />
    </div>
  );
}

export function ViewBody({ scrollRef, children }: { scrollRef?: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  return <div ref={scrollRef} className="apps-scroll min-h-0 flex-1 overflow-y-auto px-6 pb-8">{children}</div>;
}
