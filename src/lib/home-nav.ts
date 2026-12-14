import { useEffect, useSyncExternalStore } from "react";
import type { MenuState } from "@/lib/bot-menu";
import { readAdvancedMode } from "@/lib/interface-mode";
import { PHONE_LAYOUT } from "@/lib/use-media-query";
import { withViewTransition } from "@/lib/view-transition";

export type HomeNavDirection = "push" | "pop" | "fade";

export const HOME_NAV_ATTRIBUTE = "data-home-nav";

export function homeNavStacks(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(PHONE_LAYOUT).matches && !readAdvancedMode();
}

export function homeNavTransition(direction: HomeNavDirection, update: () => void): void {
  withViewTransition(update, { name: HOME_NAV_ATTRIBUTE, value: direction });
}

let homeOpen = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readHomeOpen = () => homeOpen;

export function useHomeOpen(): boolean {
  return useSyncExternalStore(subscribe, readHomeOpen, () => false);
}

export interface HomeGate {
  advanced: boolean;
  sidebarInline: boolean;
  calendarFocus: boolean;
}

export function homeAllowed({ advanced, sidebarInline, calendarFocus }: HomeGate): boolean {
  return !advanced && sidebarInline && !calendarFocus;
}

export function useHomeShown(gate: HomeGate): boolean {
  const open = useHomeOpen();
  const allowed = homeAllowed(gate);
  useEffect(() => {
    if (open && !allowed) setHomeOpen(false);
  }, [open, allowed]);
  return open && allowed;
}

export interface HomeChange {
  also?: () => void;
  toChat?: boolean;
}

export function setHomeOpen(open: boolean, { also, toChat = false }: HomeChange = {}): void {
  if (open === homeOpen && !also) return;
  const update = () => {
    also?.();
    homeOpen = open;
    for (const listener of listeners) listener();
  };
  if (toChat && open !== homeOpen) homeNavTransition("fade", update);
  else update();
}

let botMenuHost: ((menu: MenuState) => void) | null = null;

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
  onHome: boolean;
}

let renameRequest: BotRenameRequest | null = null;
const readRenameRequest = () => renameRequest;

export function requestBotRename(botId: string): void {
  renameRequest = { botId, nonce: (renameRequest?.nonce ?? 0) + 1, onHome: homeOpen };
  for (const listener of listeners) listener();
}

export function useBotRenameRequest(onHome: boolean): BotRenameRequest | null {
  const request = useSyncExternalStore(subscribe, readRenameRequest, () => null);
  return request?.onHome === onHome ? request : null;
}
