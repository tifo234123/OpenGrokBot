// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Notification } from "../../../shared/notification";

const fixture = vi.hoisted(() => ({ advanced: false, openThread: vi.fn() }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => fixture.advanced }));
vi.mock("@/lib/thread-preferences", () => ({ useShowThreads: () => false }));
vi.mock("@/state/thread-navigation", () => ({ openThread: fixture.openThread }));
vi.mock("@/state/store-ref", () => ({ useStoreRef: () => ({ dispatch: () => {}, state: () => ({}) }) }));
vi.mock("@/state/store-select", () => ({ useStoreSelector: () => undefined }));
vi.mock("../Avatar", () => ({ BotAvatar: () => null }));

import { offerInAppBanner } from "@/lib/in-app-banner";
import { InAppBannerHost } from "./InAppBanner";

let root: Root;
let container: HTMLElement;
const note = (kind: Notification["kind"], threadId: string): Notification => ({ kind, botId: "scout", botName: "Scout", threadId, title: "Scout", body: `About ${threadId}` });
const offer = (kind: Notification["kind"], threadId: string) => {
  let taken = false;
  act(() => { taken = offerInAppBanner(note(kind, threadId), true, null); });
  return taken;
};
const banner = () => document.querySelector<HTMLElement>("[data-home-banner]");
const shownBody = () => banner()?.textContent ?? null;
const wait = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  fixture.advanced = false;
  fixture.openThread.mockClear();
  document.documentElement.dataset.reducedMotion = "true";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(h(InAppBannerHost)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  delete document.documentElement.dataset.reducedMotion;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the in-app banner", () => {
  it("shows on the page's top layer and leaves by itself after five seconds", async () => {
    expect(offer("turn-failed", "t1")).toBe(true);
    expect(banner()!.closest("body > *")).not.toBe(container);
    await wait(4999);
    expect(banner()).not.toBeNull();
    await wait(1);
    expect(banner()).toBeNull();
  });

  it("slides out before it goes while motion is on", async () => {
    delete document.documentElement.dataset.reducedMotion;
    offer("turn-failed", "t1");
    await wait(5000);
    expect(banner()!.hasAttribute("data-leaving")).toBe(true);
    await act(async () => { banner()!.dispatchEvent(new Event("animationend", { bubbles: true })); });
    expect(banner()).toBeNull();
  });

  it("stays while the pointer is over it, and counts five seconds again once it has left", async () => {
    offer("turn-failed", "t1");
    await wait(3000);
    await act(async () => { banner()!.dispatchEvent(new PointerEvent("pointerover", { bubbles: true })); });
    await wait(20_000);
    expect(banner()).not.toBeNull();
    await act(async () => { banner()!.dispatchEvent(new PointerEvent("pointerout", { bubbles: true })); });
    await wait(4999);
    expect(banner()).not.toBeNull();
    await wait(1);
    expect(banner()).toBeNull();
  });

  it("does not mount in Advanced mode, so the notice goes to the system", async () => {
    fixture.advanced = true;
    await act(async () => root.render(h(InAppBannerHost)));
    expect(offer("approval", "t1")).toBe(false);
    expect(banner()).toBeNull();
  });

  it("replaces a finished bot's notice with a newer one", () => {
    offer("turn-failed", "t1");
    expect(offer("turn-failed", "t2")).toBe(true);
    expect(shownBody()).toContain("About t2");
  });

  it.each(["approval", "question"] as const)("keeps an %s on screen when a newer notice arrives, and shows that one after it", async (kind) => {
    offer(kind, "t1");
    expect(offer("turn-failed", "t2")).toBe(true);
    expect(banner()!.getAttribute("data-home-banner")).toBe(kind);
    expect(shownBody()).toContain("About t1");
    await wait(5000);
    expect(shownBody()).toContain("About t2");
    await wait(5000);
    expect(banner()).toBeNull();
  });

  it("holds three notices behind an approval and leaves a fourth to the system", async () => {
    offer("approval", "t1");
    expect([offer("turn-failed", "t2"), offer("turn-failed", "t3"), offer("turn-failed", "t4"), offer("turn-failed", "t5")]).toEqual([true, true, true, false]);
    await wait(5000);
    expect(shownBody()).toContain("About t2");
    await wait(5000);
    expect(shownBody()).toContain("About t3");
    await wait(5000);
    expect(shownBody()).toContain("About t4");
    await wait(5000);
    expect(banner()).toBeNull();
  });

  it("shows the next waiting notice when the approval is opened", async () => {
    offer("approval", "t1");
    offer("turn-failed", "t2");
    await act(async () => banner()!.querySelector("button")!.click());
    expect(fixture.openThread).toHaveBeenCalledTimes(1);
    expect(shownBody()).toContain("About t2");
  });
});
