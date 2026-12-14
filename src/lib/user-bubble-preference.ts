import { useSyncExternalStore } from "react";

import { readAdvancedMode, useAdvancedMode } from "./interface-mode";
import { REFERENCE_SKINS, subscribeSkin, type SkinId } from "./skins";

export const USER_BUBBLE_COLOR_KEY = "omb-color-user-bubbles";

let sessionChoice: boolean | undefined;
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function storedChoice(): boolean | undefined {
  if (sessionChoice !== undefined) return sessionChoice;
  try {
    const stored = storage()?.getItem(USER_BUBBLE_COLOR_KEY);
    return stored === "1" ? true : stored === "0" ? false : undefined;
  } catch {
    return undefined;
  }
}

function wearingNeutralBubble(): boolean {
  try {
    return REFERENCE_SKINS.includes(document.documentElement.dataset.skin as SkinId);
  } catch {
    return false;
  }
}

/** Until the person chooses, their messages take the bot's colour in Simple mode, except under a skin that draws its
 * own bubble, and the skin's in Advanced. */
export function readColorUserBubbles(): boolean {
  return storedChoice() ?? (!readAdvancedMode() && !wearingNeutralBubble());
}

function notify() {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key !== USER_BUBBLE_COLOR_KEY && event.key !== null) return;
  if (event.storageArea && event.storageArea !== storage()) return;
  sessionChoice = undefined;
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export function setColorUserBubbles(enabled: boolean): void {
  sessionChoice = enabled;
  try {
    storage()?.setItem(USER_BUBBLE_COLOR_KEY, enabled ? "1" : "0");
  } catch {
  }
  notify();
}

export function useColorUserBubbles(): boolean {
  const stored = useSyncExternalStore(subscribe, storedChoice, storedChoice);
  const advanced = useAdvancedMode();
  const neutral = useSyncExternalStore(subscribeSkin, wearingNeutralBubble, () => false);
  return stored ?? (!advanced && !neutral);
}
