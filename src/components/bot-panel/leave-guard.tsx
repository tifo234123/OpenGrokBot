import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { holdBotPanelExits } from "@/lib/bot-panel-exit";
import { t } from "@/lib/i18n";
import { ConfirmDialog } from "../ConfirmDialog";

const UnsavedChanges = createContext<(dirty: boolean) => void>(() => {});

export const UnsavedChangesProvider = UnsavedChanges.Provider;

export function useUnsavedChanges(dirty: boolean): void {
  const report = useContext(UnsavedChanges);
  useEffect(() => {
    report(dirty);
    return () => report(false);
  }, [dirty, report]);
}

/** `leave` runs a way out at once, or after "Discard" while the page holds unsaved edits. While it does, an action
 * that would take the whole panel away asks the same question. */
export function useLeaveGuard(onDiscard: () => void) {
  const dirty = useRef(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const leave = useCallback((action: () => void) => {
    if (dirty.current) setPending(() => action);
    else action();
  }, []);
  const report = useCallback((next: boolean) => {
    dirty.current = next;
    holdBotPanelExits(next ? leave : null);
  }, [leave]);
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title={t("botProfile.discard.title")}
      body={t("botProfile.discard.body")}
      confirmLabel={t("botProfile.discard.confirm")}
      cancelLabel={t("botProfile.discard.keep")}
      onCancel={() => setPending(null)}
      onConfirm={() => {
        const action = pending;
        report(false);
        setPending(null);
        onDiscard();
        action?.();
      }}
    />
  );
  return { report, leave, dialog };
}
