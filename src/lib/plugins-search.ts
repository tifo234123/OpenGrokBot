let pending = "";
const listeners = new Set<(text: string) => void>();

/** The search the Plugins panel opens with next, or shows at once when it is open, so an app named elsewhere is found
 * there without typing it again. */
export function searchPluginsFor(text: string): void {
  pending = text;
  for (const listener of listeners) listener(text);
}

export const pendingPluginsSearch = (): string => pending;

export function clearPluginsSearch(): void { pending = ""; }

/** An open Plugins panel hears each search asked for while it is open; the returned function stops it. */
export function onPluginsSearch(listener: (text: string) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
