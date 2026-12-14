import { useSyncExternalStore } from "react";

/** A starred Library link: its page (the address without a fragment), the title it was listed under and when it was
 * starred, so the Library can list it while another conversation is open. */
export interface StarredLink { page: string; title: string; at: number }

/** Starred Library links live only in this browser's storage, per bot: the server keeps no favourites. */
const KEY = "omb-library-favourites";
const NONE: readonly StarredLink[] = [];

type Stars = Record<string, StarredLink[]>;

let cache: { raw: string | null; stars: Stars } | null = null;
let memory: Stars = {};
const listeners = new Set<() => void>();

const isStar = (value: unknown): value is StarredLink => {
  if (!value || typeof value !== "object") return false;
  const star = value as Partial<StarredLink>;
  return typeof star.page === "string" && typeof star.title === "string" && typeof star.at === "number" && Number.isFinite(star.at);
};

function readStars(): Stars {
  let raw: string | null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return memory;
  }
  if (cache?.raw === raw) return cache.stars;
  const stars: Stars = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [botId, list] of Object.entries(parsed)) {
        const kept = Array.isArray(list) ? list.filter(isStar) : [];
        if (kept.length) stars[botId] = kept.map(({ page, title, at }) => ({ page, title, at }));
      }
    }
  } catch {}
  cache = { raw, stars };
  return stars;
}

function writeStars(stars: Stars): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(stars));
  } catch {
    memory = stars;
  }
  for (const listener of listeners) listener();
}

export function starredLinks(botId: string): readonly StarredLink[] {
  return readStars()[botId] ?? NONE;
}

export function setLinkStarred(botId: string, link: Pick<StarredLink, "page" | "title">, starred: boolean, at = Date.now()): void {
  const stars = { ...readStars() };
  const rest = (stars[botId] ?? []).filter((item) => item.page !== link.page);
  if (starred) rest.push({ page: link.page, title: link.title, at });
  if (rest.length) stars[botId] = rest;
  else delete stars[botId];
  writeStars(stars);
}

/** Forgets the stars of every bot not in `botIds`: a deleted bot's stars would otherwise stay on this device for good. */
export function pruneLinkStars(botIds: ReadonlySet<string>): void {
  const stars = readStars();
  const kept = Object.fromEntries(Object.entries(stars).filter(([botId]) => botIds.has(botId)));
  if (Object.keys(kept).length !== Object.keys(stars).length) writeStars(kept);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) listener(); };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

export function useStarredLinks(botId: string): readonly StarredLink[] {
  return useSyncExternalStore(subscribe, () => starredLinks(botId), () => NONE);
}
