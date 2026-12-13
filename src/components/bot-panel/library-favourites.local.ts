import { useSyncExternalStore } from "react";

/** Starred Library links live only in this browser's storage, per bot: the server keeps no favourites. */
const KEY = "omb-library-favourites";
const EMPTY: ReadonlySet<string> = new Set();

type Stars = Record<string, string[]>;

let cache: { raw: string | null; stars: Stars } | null = null;
let memory: Stars = {};
const listeners = new Set<() => void>();

function readStars(): Stars {
  let raw: string | null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return memory;
  }
  if (cache?.raw === raw) return cache.stars;
  let stars: Stars = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      stars = Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string[]] =>
        Array.isArray(entry[1]) && entry[1].every((url) => typeof url === "string")));
    }
  } catch {}
  cache = { raw, stars };
  return stars;
}

const sets = new Map<string, { list: string[] | undefined; set: ReadonlySet<string> }>();

export function starredLinks(botId: string): ReadonlySet<string> {
  const list = readStars()[botId];
  const known = sets.get(botId);
  if (known && known.list === list) return known.set;
  const set = list ? new Set(list) : EMPTY;
  sets.set(botId, { list, set });
  return set;
}

export function setLinkStarred(botId: string, url: string, starred: boolean): void {
  const stars = { ...readStars() };
  const rest = (stars[botId] ?? []).filter((item) => item !== url);
  if (starred) rest.push(url);
  if (rest.length) stars[botId] = rest;
  else delete stars[botId];
  try {
    localStorage.setItem(KEY, JSON.stringify(stars));
  } catch {
    memory = stars;
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) listener(); };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

export function useStarredLinks(botId: string): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => starredLinks(botId), () => EMPTY);
}
