import type { Notification } from "../../shared/notification";
import { finishedNotificationsEnabled, reportNotificationsEnabled } from "./notification-preferences";

/** A bot finished, or waits on the person: what the in-app banner shows while the app is in front. */
const BANNER_KINDS: ReadonlySet<Notification["kind"]> = new Set(["done", "question", "approval", "sign-in", "secret", "turn-failed", "wait"]);

/** Shows a notification in the app and says whether it did. */
export type InAppBannerShow = (note: Notification) => boolean;

let host: InAppBannerShow | null = null;

/** The mounted banner. Only one shows at a time; the latest host to register takes them. */
export function registerInAppBanner(show: InAppBannerShow): () => void {
  host = show;
  return () => {
    if (host === show) host = null;
  };
}

/** Hands a notification to the in-app banner while the app has focus and the person is not already reading that thread.
 * True when the banner showed it, so the operating system's notification stays quiet. */
export function offerInAppBanner(note: Notification, focused: boolean, visibleThreadId?: string | null): boolean {
  if (!host || !focused || visibleThreadId === note.threadId || !BANNER_KINDS.has(note.kind)) return false;
  if (note.kind === "done" && !(note.routine ? reportNotificationsEnabled() : finishedNotificationsEnabled())) return false;
  return host(note);
}
