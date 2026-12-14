import { useSyncExternalStore } from "react";

/** Simple mode's new message: while open, the chat column is the "To:" picker and the sidebar leads with a "New chat"
 * row. `more` counts asks for the sidebar's + menu, which holds what the picker leaves out. */
interface Compose { open: boolean; more: number }

let state: Compose = { open: false, more: 0 };
const listeners = new Set<() => void>();
const set = (next: Compose) => { state = next; for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const startCompose = (): void => { if (!state.open) set({ ...state, open: true }); };
export const endCompose = (): void => { if (state.open) set({ ...state, open: false }); };
/** Read during a render that already subscribes through `useCompose`. */
export const composing = (): boolean => state.open;
export const askForMore = (): void => set({ open: false, more: state.more + 1 });

export function useCompose(): Compose {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
