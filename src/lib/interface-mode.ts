import { useSyncExternalStore } from "react";

import { hasPriorRun } from "./prior-run";
import { SIMPLE_ONLY } from "./simple-only";
import { windowPrefChanged } from "./window-pref-changes";

export const ADVANCED_MODE_KEY = "omb-advanced-mode";

let sessionChoice: boolean | undefined;
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function readAdvancedMode(): boolean {
  if (SIMPLE_ONLY) return false;
  if (sessionChoice !== undefined) return sessionChoice;
  try {
    const store = storage();
    const stored = store?.getItem(ADVANCED_MODE_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
    return hasPriorRun(store);
  } catch {
    return false;
  }
}

export function settleAdvancedModeDefault(): void {
  try {
    if (storage()?.getItem(ADVANCED_MODE_KEY) == null) setAdvancedMode(readAdvancedMode());
  } catch {
  }
}

/** Marks the page `data-interface="simple"` or `"advanced"`, so a stylesheet can keep a rule to one mode. */
function markInterfaceMode(): void {
  // Tests stub `document` with objects that have no root element.
  const root = typeof document === "undefined" ? undefined : document.documentElement;
  if (root?.dataset) root.dataset.interface = readAdvancedMode() ? "advanced" : "simple";
}
markInterfaceMode();

function notify() {
  markInterfaceMode();
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key !== ADVANCED_MODE_KEY && event.key !== null) return;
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

export function setAdvancedMode(enabled: boolean): void {
  if (SIMPLE_ONLY) return;
  sessionChoice = enabled;
  try {
    storage()?.setItem(ADVANCED_MODE_KEY, enabled ? "1" : "0");
  } catch {
  }
  notify();
  windowPrefChanged();
}

export function useAdvancedMode(): boolean {
  return useSyncExternalStore(subscribe, readAdvancedMode, () => false);
}
