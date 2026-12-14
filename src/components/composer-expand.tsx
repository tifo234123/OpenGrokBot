import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

const ROW_GAP = 6;
let measureContext: CanvasRenderingContext2D | null | undefined;

function textWidth(text: string, font: string): number | null {
  if (measureContext === undefined) {
    try {
      measureContext = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    } catch {
      measureContext = null;
    }
  }
  if (!measureContext) return null;
  measureContext.font = font;
  return measureContext.measureText(text).width;
}

export function needsSecondLine(text: string, room: number, measure: (text: string) => number | null): boolean {
  if (text.includes("\n")) return true;
  if (!text) return false;
  const width = measure(text);
  return width !== null && room > 0 && width > room;
}

function fieldRoom(shell: HTMLElement, input: HTMLTextAreaElement): number {
  const row = shell.querySelector<HTMLElement>("[data-composer-row]");
  if (!row) return 0;
  const lead = row.querySelector<HTMLElement>("[data-composer-lead]")?.offsetWidth ?? 0;
  const actions = row.querySelector<HTMLElement>("[data-composer-actions]")?.offsetWidth ?? 0;
  const style = getComputedStyle(input);
  const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  return row.clientWidth - lead - actions - ROW_GAP * 2 - padding;
}

/** Calls `onChange` whenever the row, the + beside the field or the buttons after it change size, as when Stop, Call or
 * the mic comes or goes. */
export function watchFieldRoom(shell: HTMLElement, onChange: () => void): (() => void) | undefined {
  if (typeof ResizeObserver === "undefined") return undefined;
  const observer = new ResizeObserver(onChange);
  for (const part of shell.querySelectorAll("[data-composer-row], [data-composer-lead], [data-composer-actions]")) observer.observe(part);
  return () => observer.disconnect();
}

/** Simple mode's field: whether the message has outgrown one line, so it takes the whole width above the buttons, and
 * whether the person enlarged it. Sending folds an enlarged field back, and so does `fold`, which says whether it did. */
export function useComposerField(shellRef: RefObject<HTMLDivElement | null>, inputRef: RefObject<HTMLTextAreaElement | null>, text: string, on: boolean) {
  const [wrapped, setWrapped] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const measure = useCallback(() => {
    const shell = shellRef.current;
    const input = inputRef.current;
    if (!on || !shell || !input) return setWrapped(false);
    const font = getComputedStyle(input).font;
    setWrapped(needsSecondLine(text, fieldRoom(shell, input), (value) => textWidth(value, font)));
  }, [shellRef, inputRef, text, on]);
  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    const shell = shellRef.current;
    if (on && shell) return watchFieldRoom(shell, measure);
  }, [shellRef, on, measure]);
  useEffect(() => { if (!text) setExpanded(false); }, [text]);
  const fold = () => {
    if (!on || !expanded) return false;
    setExpanded(false);
    return true;
  };
  const toggle = () => {
    setExpanded((now) => !now);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  return { wrapped: on && (wrapped || expanded), expanded: on && expanded, toggle, fold };
}

export function ComposerExpandButton({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const label = t(expanded ? "composer.collapse" : "composer.expand");
  const Icon = expanded ? Minimize2 : Maximize2;
  return (
    <button
      type="button"
      data-composer-expand={expanded ? "expanded" : ""}
      aria-label={label}
      aria-pressed={expanded}
      title={label}
      onClick={onToggle}
      className={cn("absolute end-0 top-0 z-[2] flex size-7 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-120 hover:bg-ink/[0.06] hover:text-ink motion-reduce:transition-none")}
    >
      <Icon size={16} aria-hidden="true" className="rtl:-scale-x-100" />
    </button>
  );
}
