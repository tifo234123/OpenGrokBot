import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** The send button in Simple mode: filled with the chat's bot colour where the chat defines one, else the accent. */
export const BOT_ACCENT_SEND = {
  className: "hover:brightness-110 disabled:opacity-40",
  style: { backgroundColor: "var(--bot-accent, var(--color-accent))", color: "var(--bot-accent-ink, var(--color-accent-ink))" },
};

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

/** Whether `text` needs more than the one line the field has beside the composer's buttons. The width is what the field
 * gets in the one-row layout, so the answer is the same whichever layout is showing and the two never flip-flop. */
export function needsSecondLine(text: string, room: number, measure: (text: string) => number | null): boolean {
  if (text.includes("\n")) return true;
  if (!text) return false;
  const width = measure(text);
  return width !== null && room > 0 && width > room;
}

function listOpenBeside(shell: HTMLElement): boolean {
  return Boolean(shell.parentElement?.parentElement?.querySelector(':scope > [role="listbox"]'));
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

/** Simple mode's field: whether the message has outgrown one line, so it takes the whole width above the buttons, and
 * whether the person enlarged it. Escape or sending folds an enlarged field back. */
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
    const row = shellRef.current?.querySelector("[data-composer-row]");
    if (!on || !row || typeof ResizeObserver === "undefined") return;
    let width = row.clientWidth;
    const observer = new ResizeObserver(() => {
      if (row.clientWidth === width) return;
      width = row.clientWidth;
      measure();
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, [shellRef, on, measure]);
  useEffect(() => { if (!text) setExpanded(false); }, [text]);
  // Captured on the shell, before the field's own Escape (which cancels a reply or leaves the field), so one Escape folds
  // the enlarged field and does nothing else. An open @ or / list keeps its Escape.
  useEffect(() => {
    const shell = shellRef.current;
    if (!expanded || !shell) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.target !== inputRef.current || event.isComposing || listOpenBeside(shell)) return;
      event.preventDefault();
      event.stopPropagation();
      setExpanded(false);
    };
    shell.addEventListener("keydown", onKey, true);
    return () => shell.removeEventListener("keydown", onKey, true);
  }, [expanded, shellRef, inputRef]);
  const toggle = () => {
    setExpanded((now) => !now);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  return { wrapped: on && (wrapped || expanded), expanded: on && expanded, toggle };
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
