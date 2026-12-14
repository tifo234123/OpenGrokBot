import type { ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { bundledLogo, lightTile, tileColour } from "@/lib/app-marks";
import { ServiceIcon, type ToolkitCard } from "../ServiceIcon";

/** An app's mark in the modal's rounded square, with a dark rim when the mark is white. */
export function AppIcon({ card, className }: { card: ToolkitCard; className?: string }) {
  const light = !bundledLogo(card) && lightTile(tileColour(card));
  return (
    <span className={cn("apps-icon flex items-center justify-center bg-ink/[0.04]", className)} data-light={light ? "" : undefined}>
      <ServiceIcon card={card} className="size-full rounded-none" />
    </span>
  );
}

/** One app in the modal's two-column lists: its icon, name and one grey line, and what sits at its end. */
export function AppRow({ card, line, end, onOpen }: {
  card: ToolkitCard;
  line: string;
  end?: ReactNode;
  onOpen?: () => void;
}) {
  return (
    <div data-apps-row={card.slug} data-clickable={onOpen ? "" : undefined} className="apps-row relative flex min-w-0 items-center gap-3 px-2 py-2">
      {onOpen && (
        <button type="button" onClick={onOpen} aria-label={card.label} className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
      )}
      <AppIcon card={card} />
      <div className="pointer-events-none relative min-w-0 flex-1">
        <div dir="auto" className="truncate text-[15px] leading-5 text-ink">{card.label}</div>
        <div dir="auto" title={line} className="apps-muted truncate text-[14px] leading-5">{line}</div>
      </div>
      {end && <div className="relative shrink-0">{end}</div>}
    </div>
  );
}

export function AddedMark() {
  return (
    <span data-apps-added="" className="apps-status-ok inline-flex h-7 items-center gap-1 px-1 text-[14px] font-medium leading-5">
      <Check size={14} strokeWidth={2.5} aria-hidden="true" />
      {t("apps.simple.added")}
    </span>
  );
}

export function BusyPill() {
  return <span className="apps-pill" aria-busy="true"><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /></span>;
}
