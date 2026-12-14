import { afterEach, describe, expect, it, vi } from "vitest";
import type { Notification } from "../../shared/notification";
import { bannerLineAfterShown, bannerLineWith, EMPTY_BANNER_LINE, offerInAppBanner, registerInAppBanner } from "./in-app-banner";

const note = (extra: Partial<Notification> = {}): Notification =>
  ({ kind: "done", botId: "scout", botName: "Scout", threadId: "t1", title: "Scout", body: "Done.", ...extra });

let release: (() => void) | null = null;
afterEach(() => { release?.(); release = null; });

describe("offerInAppBanner", () => {
  it("leaves the notification to the system while no banner is mounted", () => {
    expect(offerInAppBanner(note(), true, null)).toBe(false);
  });

  it("shows a finished bot or one waiting on the person while the app has focus", () => {
    const show = vi.fn(() => true);
    release = registerInAppBanner(show);
    expect(offerInAppBanner(note(), true, "other")).toBe(true);
    expect(offerInAppBanner(note({ kind: "question" }), true, null)).toBe(true);
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("does not take what it would not show", () => {
    const show = vi.fn(() => true);
    release = registerInAppBanner(show);
    expect(offerInAppBanner(note(), false, null)).toBe(false);
    expect(offerInAppBanner(note(), true, "t1")).toBe(false);
    expect(offerInAppBanner(note({ kind: "spend" }), true, null)).toBe(false);
    expect(offerInAppBanner(note({ kind: "mention" }), true, null)).toBe(false);
    expect(show).not.toHaveBeenCalled();
  });

  it("leaves the notification to the system when the banner declines it", () => {
    release = registerInAppBanner(() => false);
    expect(offerInAppBanner(note(), true, null)).toBe(false);
  });

  it("stops taking notifications once its host unmounts", () => {
    registerInAppBanner(() => true)();
    expect(offerInAppBanner(note(), true, null)).toBe(false);
  });
});

describe("the banner's line of notices", () => {
  const threads = (line: ReturnType<typeof bannerLineWith>) => ({ shown: line?.shown?.note.threadId ?? null, waiting: line?.waiting.map((one) => one.threadId) });

  it("lets a newer notice take the place of a finished bot's", () => {
    const first = bannerLineWith(EMPTY_BANNER_LINE, note({ threadId: "a" }))!;
    const second = bannerLineWith(first, note({ threadId: "b" }))!;
    expect(threads(second)).toEqual({ shown: "b", waiting: [] });
    expect(second.shown!.key).not.toBe(first.shown!.key);
  });

  it.each(["approval", "question", "sign-in", "secret"] as const)("keeps a shown %s and queues what comes after it, in order", (kind) => {
    let line = bannerLineWith(EMPTY_BANNER_LINE, note({ kind, threadId: "ask" }))!;
    line = bannerLineWith(line, note({ threadId: "b" }))!;
    line = bannerLineWith(line, note({ threadId: "c" }))!;
    expect(threads(line)).toEqual({ shown: "ask", waiting: ["b", "c"] });
    line = bannerLineAfterShown(line);
    expect(threads(line)).toEqual({ shown: "b", waiting: ["c"] });
    expect(threads(bannerLineWith(line, note({ threadId: "d" })))).toEqual({ shown: "b", waiting: ["c", "d"] });
    expect(threads(bannerLineAfterShown(bannerLineAfterShown(line)))).toEqual({ shown: null, waiting: [] });
  });

  it("takes no more than three waiting notices", () => {
    let line = bannerLineWith(EMPTY_BANNER_LINE, note({ kind: "approval", threadId: "ask" }))!;
    for (const threadId of ["b", "c", "d"]) line = bannerLineWith(line, note({ threadId }))!;
    expect(line.waiting).toHaveLength(3);
    expect(bannerLineWith(line, note({ threadId: "e" }))).toBeNull();
  });
});
