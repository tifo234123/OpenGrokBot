import { afterEach, describe, expect, it, vi } from "vitest";
import type { Notification } from "../../shared/notification";
import { offerInAppBanner, registerInAppBanner } from "./in-app-banner";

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
