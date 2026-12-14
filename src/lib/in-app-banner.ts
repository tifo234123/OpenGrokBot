import type { Notification } from "../../shared/notification";
import { finishedNotificationsEnabled, reportNotificationsEnabled } from "./notification-preferences";

const BANNER_KINDS: ReadonlySet<Notification["kind"]> = new Set(["done", "question", "approval", "sign-in", "secret", "turn-failed", "wait"]);
const ASKS_THE_PERSON: ReadonlySet<Notification["kind"]> = new Set(["question", "approval", "sign-in", "secret"]);
const WAITING_MAX = 3;

export interface BannerLine {
  shown: { note: Notification; key: number } | null;
  waiting: readonly Notification[];
  count: number;
}

export const EMPTY_BANNER_LINE: BannerLine = { shown: null, waiting: [], count: 0 };

export function bannerLineWith(line: BannerLine, note: Notification): BannerLine | null {
  const replaceable = !line.shown || (line.waiting.length === 0 && !ASKS_THE_PERSON.has(line.shown.note.kind));
  if (replaceable) return { shown: { note, key: line.count + 1 }, waiting: [], count: line.count + 1 };
  if (line.waiting.length >= WAITING_MAX) return null;
  return { ...line, waiting: [...line.waiting, note] };
}

export function bannerLineAfterShown(line: BannerLine): BannerLine {
  const [next, ...waiting] = line.waiting;
  if (!next) return { ...line, shown: null, waiting: [] };
  return { shown: { note: next, key: line.count + 1 }, waiting, count: line.count + 1 };
}

export type InAppBannerShow = (note: Notification) => boolean;

let host: InAppBannerShow | null = null;

export function registerInAppBanner(show: InAppBannerShow): () => void {
  host = show;
  return () => {
    if (host === show) host = null;
  };
}

export function offerInAppBanner(note: Notification, focused: boolean, visibleThreadId?: string | null): boolean {
  if (!host || !focused || visibleThreadId === note.threadId || !BANNER_KINDS.has(note.kind)) return false;
  if (note.kind === "done" && !(note.routine ? reportNotificationsEnabled() : finishedNotificationsEnabled())) return false;
  return host(note);
}
