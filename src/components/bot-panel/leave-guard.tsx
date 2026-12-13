import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { t } from "@/lib/i18n";
import { ConfirmDialog } from "../ConfirmDialog";

const UnsavedChanges = createContext<(dirty: boolean) => void>(() => {});

export const UnsavedChangesProvider = UnsavedChanges.Provider;

/** Marks the page as holding unsaved edits while `dirty`, so leaving it asks first. */
export function useUnsavedChanges(dirty: boolean): void {
  const report = useContext(UnsavedChanges);
  useEffect(() => {
    report(dirty);
    return () => report(false);
  }, [dirty, report]);
}

/** Runs a way out of the page at once, or after "Discard" while the page holds unsaved edits. */
export function useLeaveGuard(onDiscard: () => void) {
  const dirty = useRef(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const report = useCallback((next: boolean) => { dirty.current = next; }, []);
  const leave = useCallback((action: () => void) => {
    if (dirty.current) setPending(() => action);
    else action();
  }, []);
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
        dirty.current = false;
        setPending(null);
        onDiscard();
        action?.();
      }}
    />
  );
  return { report, leave, dialog };
}
