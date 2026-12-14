import { useSyncExternalStore } from "react";

/** The routine Simple's right panel shows in place of the bot view, per bot: a routine id, or "new" for the empty form. */
export type RoutineViewTarget = string;

const shown = new Map<string, RoutineViewTarget>();
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function openRoutineView(botId: string, target: RoutineViewTarget): void {
  shown.set(botId, target);
  emit();
}

export function closeRoutineView(botId: string): void {
  if (!shown.delete(botId)) return;
  emit();
}

export function useRoutineView(botId: string): RoutineViewTarget | null {
  const read = () => shown.get(botId) ?? null;
  try {
    return useSyncExternalStore(subscribe, read, read);
  } catch {
    // Called as a plain function outside React (unit tests that read a component's element tree).
    return read();
  }
}

export const POP_MS = 240;

/** The bot view comes back by sliding in from the start edge, the push reversed; the attribute lives on the panel because
 * the views it moves are the computer panel's own children. */
export function popRightPanel(from: Element | null): void {
  const panel = from?.closest<HTMLElement>("[data-computer-panel]");
  if (!panel) return;
  panel.removeAttribute("data-right-panel-pop");
  void panel.offsetWidth;
  panel.setAttribute("data-right-panel-pop", "");
  setTimeout(() => panel.removeAttribute("data-right-panel-pop"), POP_MS + 40);
}
