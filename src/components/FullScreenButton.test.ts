// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./DesktopCapabilities", async (importOriginal) => ({
  ...await importOriginal<typeof import("./DesktopCapabilities")>(),
  useCaptionChrome: () => ({ padClass: undefined, dragProps: {}, noDragStyle: undefined }),
  useDesktopCapabilities: () => ({ ready: true, capabilities: { windowChrome: "native" } }),
}));

const { FullScreenButton } = await import("./FullScreenButton");
const { askComputerFullScreen, takeComputerFullScreen } = await import("@/lib/computer-panel-focus");
const { setAdvancedMode } = await import("@/lib/interface-mode");

let root: Root;
let props: Parameters<typeof FullScreenButton>[0];
const mount = async (patch: Partial<typeof props> = {}) => {
  props = { ...props, ...patch };
  root = createRoot(document.body.appendChild(document.createElement("div")));
  flushSync(() => root.render(createElement(FullScreenButton, props)));
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
const page = () => document.querySelector<HTMLElement>("[data-watch-full-screen]");

beforeEach(() => {
  setAdvancedMode(false);
  props = {
    held: false, frame: "data:image/png;base64,AAAA", name: "Scout", bot: { id: "bot-1", name: "Scout", color: "blue" },
    disabled: false, takeDisabled: false, error: null, onTakeControl: vi.fn(),
  };
});
afterEach(() => {
  flushSync(() => root.unmount());
  document.body.innerHTML = "";
  takeComputerFullScreen("bot-1");
  setAdvancedMode(true);
});

describe("the computer asked for full screen", () => {
  it("opens the page when it was asked for before the button existed, once", async () => {
    askComputerFullScreen("bot-1");
    await mount();
    expect(page()).not.toBeNull();
    flushSync(() => root.unmount());
    await mount();
    expect(page()).toBeNull();
  });

  it("opens the page when it is asked for while the button is up", async () => {
    await mount();
    expect(page()).toBeNull();
    flushSync(() => askComputerFullScreen("bot-1"));
    expect(page()).not.toBeNull();
  });

  it("goes on into the live desktop when the person already holds control", async () => {
    askComputerFullScreen("bot-1");
    await mount({ held: true });
    expect(props.onTakeControl).toHaveBeenCalledWith(true);
    expect(page()).toBeNull();
  });

  it("is left for another bot's button, and ignored in Advanced mode", async () => {
    askComputerFullScreen("bot-2");
    await mount();
    expect(page()).toBeNull();
    flushSync(() => root.unmount());
    setAdvancedMode(true);
    askComputerFullScreen("bot-1");
    await mount();
    expect(page()).toBeNull();
  });

  it("Escape in the help sheet closes the sheet and keeps the page", async () => {
    askComputerFullScreen("bot-1");
    await mount();
    flushSync(() => document.querySelector<HTMLElement>("[data-computer-help-button]")!.click());
    const sheet = document.querySelector<HTMLElement>("[data-computer-help]")!;
    flushSync(() => { sheet.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(document.querySelector("[data-computer-help]")).toBeNull();
    expect(page()).not.toBeNull();
  });
});
