import { useSyncExternalStore } from "react";
import type { MenuState } from "@/lib/bot-menu";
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

export interface HomeChange {
  /** Run in the same frame, such as opening the chat Home leaves for. */
  also?: () => void;
  /** True between Home and a chat: Home pops in or the chat pushes over it. Anything else changes at once. */
  toChat?: boolean;
}

export function setHomeOpen(open: boolean, { also, toChat = false }: HomeChange = {}): void {
  if (open === homeOpen && !also) return;
  try {
    globalThis.localStorage?.setItem(HOME_OPEN_KEY, open ? "1" : "0");
  } catch {
  }
  const update = () => {
    also?.();
    homeOpen = open;
    for (const listener of listeners) listener();
  };
  if (toChat && open !== homeOpen) homeNavTransition(open ? "pop" : "push", update);
  else update();
}

let botMenuHost: ((menu: MenuState) => void) | null = null;

/** The bot list's own menu (pin, archive, delete), which Home's tiles open where Home covers the list. */
export function registerHomeBotMenu(open: (menu: MenuState) => void): () => void {
  botMenuHost = open;
  return () => {
    if (botMenuHost === open) botMenuHost = null;
  };
}

export function openHomeBotMenu(menu: MenuState): void {
  botMenuHost?.(menu);
}

export interface BotRenameRequest {
  botId: string;
  nonce: number;
  /** Asked while Home covered the bot list, so Home's tile takes the name field and the covered row does not. */
  onHome: boolean;
}

let renameRequest: BotRenameRequest | null = null;
const readRenameRequest = () => renameRequest;

function homeCoversList(): boolean {
  return homeOpen && !readAdvancedMode() && typeof window !== "undefined" && window.matchMedia?.(PHONE_LAYOUT).matches === false;
}

export function requestBotRename(botId: string): void {
  renameRequest = { botId, nonce: (renameRequest?.nonce ?? 0) + 1, onHome: homeCoversList() };
  for (const listener of listeners) listener();
}

/** The latest rename asked from a bot's menu, for the surface it was asked on: Home's tiles or the bot list's rows. */
export function useBotRenameRequest(onHome: boolean): BotRenameRequest | null {
  const request = useSyncExternalStore(subscribe, readRenameRequest, () => null);
  return request?.onHome === onHome ? request : null;
}
