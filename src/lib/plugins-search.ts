let pending = "";

/** The search the Plugins panel opens with next, so an app named elsewhere is found there without typing it again. */
export function searchPluginsFor(text: string): void { pending = text; }

export const pendingPluginsSearch = (): string => pending;

export function clearPluginsSearch(): void { pending = ""; }
