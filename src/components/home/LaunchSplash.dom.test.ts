// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/interface-mode", () => ({ readAdvancedMode: () => false }));
vi.mock("../Avatar", () => ({ MausAvatar: () => null }));

import { LaunchSplash } from "./LaunchSplash";

let root: Root;
let container: HTMLElement;
let underneath: ReturnType<typeof vi.fn<(event: Event) => void>>;
const splash = () => document.querySelector<HTMLElement>("[data-launch-splash]");
const press = (key: string) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  act(() => { document.body.dispatchEvent(event); });
  return event;
};
const mount = () => act(async () => root.render(h(LaunchSplash)));

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  sessionStorage.clear();
  Object.defineProperty(navigator, "webdriver", { configurable: true, value: false });
  underneath = vi.fn<(event: Event) => void>();
  window.addEventListener("keydown", underneath);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await mount();
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.removeEventListener("keydown", underneath);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the launch splash", () => {
  it.each(["Escape", "Enter", " "])("ends on %j, and the app underneath never sees that key", (key) => {
    expect(splash()).not.toBeNull();
    const event = press(key);
    expect(splash()).toBeNull();
    expect(event.defaultPrevented).toBe(true);
    expect(underneath).not.toHaveBeenCalled();
  });

  it("stays through any other key, which goes on to the app", () => {
    const event = press("a");
    expect(splash()).not.toBeNull();
    expect(event.defaultPrevented).toBe(false);
    expect(underneath).toHaveBeenCalledTimes(1);
  });

  it("ends on a click", async () => {
    await act(async () => splash()!.click());
    expect(splash()).toBeNull();
  });

  it("ends by itself after two and a half seconds, and passes keys on from then", async () => {
    await act(async () => { vi.advanceTimersByTime(2499); });
    expect(splash()).not.toBeNull();
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(splash()).toBeNull();
    press("Enter");
    expect(underneath).toHaveBeenCalledTimes(1);
  });

  it("does not show again in the same window session", async () => {
    await act(async () => root.unmount());
    root = createRoot(container);
    await mount();
    expect(splash()).toBeNull();
  });
});
