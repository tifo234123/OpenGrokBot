import { useSyncExternalStore } from "react";

/** Message actions the server has no route for yet, kept in this browser only: emoji beyond the six the server
 * accepts, and reports. Nothing here reaches a server or another device. */

export const MORE_EMOJI = ["😮", "🙏", "🔥", "💯", "👏", "🤔", "😢", "😍", "🙌", "✅", "🚀", "💡", "👋", "😅", "🤝", "⭐"] as const;

type Saved = { reactions: Record<string, string[]>; reports: string[] };

const KEY = "omb-local-message-mock-v1";
const REPORTS_KEPT = 500;
const EMPTY: Saved = { reactions: {}, reports: [] };
const listeners = new Set<() => void>();
let saved: Saved | null = null;
let stored = true;

const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((each): each is string => typeof each === "string") : [];

function parse(value: unknown): Saved {
  if (!value || typeof value !== "object") return EMPTY;
  const { reactions, reports } = value as Record<string, unknown>;
  const kept: Record<string, string[]> = {};
  if (reactions && typeof reactions === "object" && !Array.isArray(reactions)) {
    for (const [key, emoji] of Object.entries(reactions)) {
      const list = strings(emoji);
      if (list.length) kept[key] = list;
    }
  }
  return { reactions: kept, reports: strings(reports) };
}

function load(): Saved | null {
  try {
    return parse(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return null;
  }
}

function persist(value: string | null) {
  try {
    if (value === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
    stored = true;
  } catch {
    // Private windows and full storage keep the value for this session only.
    stored = false;
  }
}

function read(): Saved {
  saved ??= load() ?? EMPTY;
  return saved;
}

const announce = () => { for (const listener of listeners) listener(); };

function update(change: (current: Saved) => Saved) {
  saved = change((stored ? load() : null) ?? read());
  persist(JSON.stringify(saved));
  announce();
}

function fromAnotherWindow(event: StorageEvent) {
  if (event.key !== null && event.key !== KEY) return;
  saved = null;
  announce();
}

const subscribe = (listener: () => void) => {
  if (!listeners.size) window.addEventListener("storage", fromAnotherWindow);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", fromAnotherWindow);
  };
};

export const messageKey = (threadId: string, messageId: string) => `${threadId}:${messageId}`;

const NONE: readonly string[] = [];

export function useLocalReactions(key: string): readonly string[] {
  return useSyncExternalStore(subscribe, () => read().reactions[key] ?? NONE, () => NONE);
}

export function toggleLocalReaction(key: string, emoji: string) {
  update((current) => {
    const mine = current.reactions[key] ?? [];
    const next = mine.includes(emoji) ? mine.filter((each) => each !== emoji) : [...mine, emoji];
    const reactions = { ...current.reactions };
    if (next.length) reactions[key] = next;
    else delete reactions[key];
    return { ...current, reactions };
  });
}

export function useReportedLocally(key: string): boolean {
  return useSyncExternalStore(subscribe, () => read().reports.includes(key), () => false);
}

export function reportLocally(key: string) {
  update((current) => (current.reports.includes(key) ? current : { ...current, reports: [...current.reports, key].slice(-REPORTS_KEPT) }));
}

export function resetLocalMessageMock() {
  saved = null;
  persist(null);
  announce();
}
