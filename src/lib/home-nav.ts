import { useSyncExternalStore } from "react";
import { readAdvancedMode } from "@/lib/interface-mode";
import { PHONE_LAYOUT } from "@/lib/use-media-query";
import { withViewTransition } from "@/lib/view-transition";

export type HomeNavDirection = "push" | "pop";

export const HOME_NAV_ATTRIBUTE = "data-home-nav";

/** Whether the bot list is Home, a screen of its own under the chat, as on a phone in Simple mode. */
export function homeNavStacks(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(PHONE_LAYOUT).matches && !readAdvancedMode();
}

/** Runs `update` as one push or pop between Home and a chat, or at once with reduced motion or without view transitions. */
export function homeNavTransition(direction: HomeNavDirection, update: () => void): void {
  withViewTransition(update, { name: HOME_NAV_ATTRIBUTE, value: direction });
}

export const HOME_OPEN_KEY = "omb-home-open";

function readStoredHomeOpen(): boolean {
  try {
    return globalThis.localStorage?.getItem(HOME_OPEN_KEY) === "1";
  } catch {
    return false;
  }
}

let homeOpen = readStoredHomeOpen();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readHomeOpen = () => homeOpen;

/** Whether Simple mode's Home covers the window at widths where the bot list sits beside the chat. */
export function useHomeOpen(): boolean {
  return useSyncExternalStore(subscribe, readHomeOpen, () => false);
}

/** Opens Home (a pop) or leaves it (a push), with `also` run in the same frame, such as opening the chat Home leaves for. */
export function setHomeOpen(open: boolean, also?: () => void): void {
  if (open === homeOpen && !also) return;
  try {
    globalThis.localStorage?.setItem(HOME_OPEN_KEY, open ? "1" : "0");
  } catch {
  }
  homeNavTransition(open ? "pop" : "push", () => {
    also?.();
    homeOpen = open;
    for (const listener of listeners) listener();
  });
}

export interface HomeBotMenu {
  botId: string;
  x: number;
  y: number;
}

let botMenuHost: ((menu: HomeBotMenu) => void) | null = null;

/** The bot list's own menu (pin, archive, delete), which Home's tiles open where Home covers the list. */
export function registerHomeBotMenu(open: (menu: HomeBotMenu) => void): () => void {
  botMenuHost = open;
  return () => {
    if (botMenuHost === open) botMenuHost = null;
  };
}

export function openHomeBotMenu(menu: HomeBotMenu): void {
  botMenuHost?.(menu);
}
