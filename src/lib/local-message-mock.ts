import { useSyncExternalStore } from "react";

/** Message actions the server has no route for yet, kept in this browser only: emoji beyond the six the server
 * accepts, and reports. Nothing here reaches a server or another device. */

export const MORE_EMOJI = ["😮", "🙏", "🔥", "💯", "👏", "🤔", "😢", "😍", "🙌", "✅", "🚀", "💡", "👋", "😅", "🤝", "⭐"] as const;

type Saved = { reactions: Record<string, string[]>; reports: string[] };

const KEY = "omb-local-message-mock-v1";
const EMPTY: Saved = { reactions: {}, reports: [] };
const listeners = new Set<() => void>();
let saved: Saved | null = null;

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

function read(): Saved {
  if (saved) return saved;
  try {
    saved = parse(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    saved = EMPTY;
  }
  return saved;
}

function write(next: Saved) {
  saved = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private windows and full storage keep the value for this session only.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const messageKey = (threadId: string, messageId: string) => `${threadId}:${messageId}`;

const NONE: readonly string[] = [];

export function useLocalReactions(key: string): readonly string[] {
  return useSyncExternalStore(subscribe, () => read().reactions[key] ?? NONE, () => NONE);
}

export function toggleLocalReaction(key: string, emoji: string) {
  const current = read();
  const mine = current.reactions[key] ?? [];
  const next = mine.includes(emoji) ? mine.filter((each) => each !== emoji) : [...mine, emoji];
  const reactions = { ...current.reactions };
  if (next.length) reactions[key] = next;
  else delete reactions[key];
  write({ ...current, reactions });
}

export function useReportedLocally(key: string): boolean {
  return useSyncExternalStore(subscribe, () => read().reports.includes(key), () => false);
}

export function reportLocally(key: string) {
  const current = read();
  if (!current.reports.includes(key)) write({ ...current, reports: [...current.reports, key] });
}

export function resetLocalMessageMock() {
  saved = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
  for (const listener of listeners) listener();
}
