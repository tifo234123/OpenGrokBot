// @vitest-environment happy-dom
// The live desktop's own lifecycle, with the connection played by the test.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Events = { connected(): void; disconnected(): void };
const fixture = vi.hoisted(() => ({
  attempts: [] as Array<{ target: string; events: Events; client: { focus: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> } }>,
  refuse: false,
  typed: [] as string[],
  pasted: [] as string[],
  help: null as null | { botId: string; threadId: string; messageId: string; site: string; place: "vm" },
  api: [] as Array<[string, { method?: string; body?: string }]>,
  apiFails: false,
  viewOnly: false,
  touch: false,
  canvases: [] as HTMLCanvasElement[],
}));
vi.mock("@/lib/desktop-connection", () => ({
  connectDesktop: async (screen: HTMLElement, target: string, options: { events: Events }) => {
    if (fixture.refuse) throw new Error("unreachable");
    const canvas = document.createElement("canvas");
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 400, right: 800, bottom: 400, x: 0, y: 0, toJSON: () => ({}) });
    screen.replaceChildren(canvas);
    fixture.canvases.push(canvas);
    const client = { focus: vi.fn(), disconnect: vi.fn() };
    fixture.attempts.push({ target, events: options.events, client });
    return client;
  },
  typeOnDesktop: (_client: unknown, text: string) => fixture.typed.push(text),
  pasteTextOnDesktop: (_client: unknown, text: string) => {
    if (fixture.viewOnly) return false;
    fixture.pasted.push(text);
    return true;
  },
}));
vi.mock("@/state/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store")>(),
  api: async (path: string, init: { method?: string; body?: string }) => {
    fixture.api.push([path, init]);
    if (fixture.apiFails) throw new Error("offline");
  },
}));
vi.mock("@/lib/use-media-query", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/use-media-query")>();
  return { ...original, useMediaQuery: (query: string) => query === original.TOUCH_SCREEN && fixture.touch };
});
vi.mock("./viewer-pill-host", () => ({
  DesktopViewerPill: () => null,
  useWaitingHelp: () => fixture.help,
}));
vi.mock("./DesktopCapabilities", async (importOriginal) => ({
  ...await importOriginal<typeof import("./DesktopCapabilities")>(),
  useCaptionChrome: () => ({ padClass: undefined, dragProps: {}, noDragStyle: undefined }),
  useDesktopCapabilities: () => ({ ready: true, capabilities: { windowChrome: "native" } }),
}));

const { LiveDesktop } = await import("./LiveDesktop");
const { setAdvancedMode } = await import("@/lib/interface-mode");
const css = readFileSync("src/styles.css", "utf8");
const noDragSelector = /\/\* Window drag regions\.[\s\S]*?\*\/\s*([^{]+)\{\s*-webkit-app-region: no-drag;/.exec(css)![1].trim();
let root: Root;
let props: Parameters<typeof LiveDesktop>[0];
const draw = (patch: Partial<typeof props> = {}) => {
  props = { ...props, ...patch };
  flushSync(() => root.render(createElement(LiveDesktop, props)));
};
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0)); };
const state = () => document.querySelector<HTMLElement>("[data-live-desktop]")?.dataset.state;
const button = (label: string) => [...document.querySelectorAll("button")].find((candidate) => candidate.textContent?.trim() === label || candidate.getAttribute("aria-label") === label);

beforeEach(async () => {
  fixture.attempts = [];
  fixture.refuse = false;
  fixture.typed = [];
  fixture.pasted = [];
  fixture.help = null;
  fixture.api = [];
  fixture.apiFails = false;
  fixture.viewOnly = false;
  fixture.touch = false;
  fixture.canvases = [];
  setAdvancedMode(true);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  props = {
    target: "local/shared", threadId: "thread", name: "Scout", poster: null, expanded: false,
    onExpandedChange: vi.fn(), onHandBack: vi.fn(), handingBack: false, onUnreachable: vi.fn(),
  };
  draw();
  await settle();
});
afterEach(() => {
  root.unmount();
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("the live desktop", () => {
  it("takes the keyboard once the desktop answers", () => {
    expect(state()).toBe("connecting");
    flushSync(() => fixture.attempts[0]!.events.connected());
    expect(state()).toBe("connected");
    expect(fixture.attempts[0]!.client.focus).toHaveBeenCalled();
  });

  it("a desktop that never answers is reported, so the computer goes back to the bot", () => {
    flushSync(() => fixture.attempts[0]!.events.disconnected());
    expect(props.onUnreachable).toHaveBeenCalledTimes(1);
  });

  it("a connection the server refuses is reported the same way", async () => {
    root.unmount();
    fixture.refuse = true;
    const container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    draw({ onUnreachable: vi.fn() });
    await settle();
    expect(props.onUnreachable).toHaveBeenCalledTimes(1);
  });

  it("a drop mid-session reconnects once by itself, then offers Reconnect", async () => {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    flushSync(() => fixture.attempts[0]!.events.connected());
    flushSync(() => fixture.attempts[0]!.events.disconnected());
    expect(state()).toBe("disconnected");
    expect(props.onUnreachable).not.toHaveBeenCalled();
    await wait(1_200);
    expect(fixture.attempts).toHaveLength(2);
    expect(fixture.attempts[0]!.client.disconnect).toHaveBeenCalled();
    flushSync(() => fixture.attempts[1]!.events.disconnected());
    await wait(1_500);
    expect(fixture.attempts, "no endless reconnect loop").toHaveLength(2);
    flushSync(() => button("Reconnect")!.click());
    await settle();
    expect(fixture.attempts).toHaveLength(3);
  });

  it("closes its connection when it goes away", () => {
    const client = fixture.attempts[0]!.client;
    root.unmount();
    expect(client.disconnect).toHaveBeenCalled();
    const container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  it("full screen keeps the same connection and offers Exit, typing and Hand back", async () => {
    flushSync(() => fixture.attempts[0]!.events.connected());
    draw({ expanded: true });
    await settle();
    expect(fixture.attempts, "growing the view must not reconnect").toHaveLength(1);
    const field = document.querySelector<HTMLInputElement>("input[aria-label='Text to type on the desktop']")!;
    flushSync(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(field, "hunter2");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    flushSync(() => field.form!.requestSubmit());
    expect(fixture.typed).toEqual(["hunter2"]);
    flushSync(() => button("Exit fullscreen")!.click());
    expect(props.onExpandedChange).toHaveBeenCalledWith(false);
    flushSync(() => button("Hand control back")!.click());
    expect(props.onHandBack).toHaveBeenCalledTimes(1);
  });

  // On macOS and frameless Windows the sidebar, chat header and frame bar under the full-screen desktop are window
  // drag regions, and Electron ignores z-index for them, so a press on the top of the live screen moved the window.
  it("full screen opts the live screen out of the window drag regions beneath it", () => {
    const desktop = () => document.querySelector<HTMLElement>("[data-live-desktop]")!;
    expect(desktop().matches(noDragSelector), "in the side panel nothing changes").toBe(false);
    draw({ expanded: true });
    expect(desktop().matches(noDragSelector)).toBe(true);
    draw({ expanded: false });
    expect(desktop().matches(noDragSelector)).toBe(false);
  });
});

describe("the live desktop full screen in Simple mode", () => {
  const find = (selector: string) => document.querySelector<HTMLElement>(selector);
  const lock = { element: null as Element | null, refuse: false };
  let clockSkew = 0;
  const openSimple = async () => {
    setAdvancedMode(false);
    draw({ expanded: true });
    await settle();
  };
  const connect = async () => {
    await openSimple();
    flushSync(() => fixture.attempts[0]!.events.connected());
  };
  const canvas = () => fixture.canvases.at(-1)!;
  const client = () => fixture.attempts.at(-1)!.client;
  const escape = (target: Element) => {
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    flushSync(() => { target.dispatchEvent(event); });
  };
  const press = (key: string) => flushSync(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
  const row = (menu: string, label: string) => [...document.querySelectorAll<HTMLElement>(`[data-computer-${menu}-menu] button`)].find((one) => one.textContent === label)!;
  const turnTrackpadOn = () => {
    flushSync(() => find("[data-computer-actions]")!.click());
    flushSync(() => find("[data-computer-trackpad-toggle]")!.click());
  };
  const personMoves = () => {
    const seen: Event[] = [];
    const listen = (event: Event) => seen.push(event);
    canvas().addEventListener("mousemove", listen);
    const move = new MouseEvent("mousemove", { bubbles: true, cancelable: true });
    Object.defineProperty(move, "movementX", { value: 30 });
    Object.defineProperty(move, "movementY", { value: 0 });
    canvas().dispatchEvent(move);
    canvas().removeEventListener("mousemove", listen);
    return { move, seen };
  };

  beforeEach(() => {
    lock.element = null;
    lock.refuse = false;
    clockSkew = 0;
    const realNow = performance.now.bind(performance);
    vi.spyOn(performance, "now").mockImplementation(() => realNow() + clockSkew);
    Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => lock.element });
    Object.defineProperty(document, "exitPointerLock", {
      configurable: true,
      value: () => {
        lock.element = null;
        document.dispatchEvent(new Event("pointerlockchange"));
      },
    });
    Object.defineProperty(HTMLElement.prototype, "requestPointerLock", {
      configurable: true,
      value(this: HTMLElement) {
        if (lock.refuse) return Promise.reject(new Error("refused"));
        lock.element = this;
        document.dispatchEvent(new Event("pointerlockchange"));
        return Promise.resolve();
      },
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("boots on a black page with Starting the desktop, then shows the desktop with no starting line left", async () => {
    await openSimple();
    expect(find("[data-live-desktop]")!.classList.contains("computer-screen")).toBe(true);
    expect(find("[data-computer-starting]")?.textContent).toBe("Starting the desktop…");
    flushSync(() => fixture.attempts[0]!.events.connected());
    expect(find("[data-computer-starting]")).toBeNull();
    expect(fixture.attempts, "moving to the page must not reconnect").toHaveLength(1);
  });

  it("offers Trackpad mode in the actions menu, ticks it when on and only then offers Recentre pointer", async () => {
    await connect();
    flushSync(() => find("[data-computer-actions]")!.click());
    expect(find("[data-computer-trackpad-toggle]")!.getAttribute("aria-checked")).toBe("false");
    expect(find("[data-computer-recentre]")).toBeNull();
    flushSync(() => find("[data-computer-trackpad-toggle]")!.click());
    flushSync(() => find("[data-computer-actions]")!.click());
    expect(find("[data-computer-trackpad-toggle]")!.getAttribute("aria-checked")).toBe("true");
    expect(find("[data-computer-recentre]")).not.toBeNull();
  });

  it("holds the mouse only on the open page of a connected desktop", async () => {
    await connect();
    turnTrackpadOn();
    expect(lock.element, "turning the mode on takes the pointer").toBe(canvas().parentElement);
    const held = personMoves();
    expect(held.seen).toHaveLength(1);
    expect(held.seen).not.toContain(held.move);

    draw({ expanded: false });
    expect(lock.element, "folding the page gives the pointer back").toBeNull();
    expect(personMoves().seen, "the panel's desktop gets the person's own mouse").toHaveLength(1);
    const folded = personMoves();
    expect(folded.seen).toEqual([folded.move]);

    draw({ expanded: true });
    flushSync(() => { canvas().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })); });
    expect(lock.element, "a click on the desktop takes the pointer again").toBe(canvas().parentElement);
    flushSync(() => fixture.attempts[0]!.events.disconnected());
    expect(lock.element, "a dropped desktop gives the pointer back").toBeNull();
    const dropped = personMoves();
    expect(dropped.seen).toEqual([dropped.move]);
  });

  it("gives the pointer back on Back and on I'm done", async () => {
    await connect();
    turnTrackpadOn();
    expect(lock.element).not.toBeNull();
    flushSync(() => find("[data-computer-back]")!.click());
    expect(lock.element).toBeNull();
    expect(props.onExpandedChange).toHaveBeenCalledWith(false);

    flushSync(() => { canvas().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })); });
    expect(lock.element).not.toBeNull();
    flushSync(() => find("[data-computer-done]")!.click());
    expect(lock.element).toBeNull();
    expect(props.onHandBack).toHaveBeenCalledTimes(1);
  });

  it("turns Trackpad mode off with a notice, and stops offering it, where the pointer lock is refused", async () => {
    lock.refuse = true;
    await connect();
    turnTrackpadOn();
    await settle();
    expect(find("[data-computer-notice]")!.textContent).toBe("Trackpad mode needs to hold your mouse pointer, and that isn't allowed here. It's been turned off.");
    const click = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    const seen: Event[] = [];
    canvas().addEventListener("mousedown", (event) => seen.push(event));
    canvas().dispatchEvent(click);
    expect(seen, "the desktop still gets the person's clicks").toEqual([click]);
    flushSync(() => find("[data-computer-actions]")!.click());
    expect(find("[data-computer-actions-menu]")).not.toBeNull();
    expect(find("[data-computer-trackpad-toggle]")).toBeNull();
  });

  it("offers Trackpad mode on a touch screen without the pointer lock or the click hint", async () => {
    fixture.touch = true;
    lock.refuse = true;
    await connect();
    turnTrackpadOn();
    await settle();
    expect(lock.element).toBeNull();
    expect(find("[data-computer-notice]")).toBeNull();
    expect(find("[data-computer-trackpad-arrow]")).not.toBeNull();
    expect(document.body.textContent).not.toContain("Press Esc to let go");
    flushSync(() => find("[data-computer-actions]")!.click());
    expect(find("[data-computer-trackpad-toggle]")!.getAttribute("aria-checked")).toBe("true");
  });

  it("shows the click hint to a mouse that has let go of the pointer", async () => {
    await connect();
    turnTrackpadOn();
    expect(document.body.textContent).not.toContain("Press Esc to let go");
    flushSync(() => document.exitPointerLock());
    expect(document.body.textContent).toContain("Click the desktop to move its pointer like a trackpad. Press Esc to let go.");
  });

  it("reads this device's clipboard only when Paste is clicked", async () => {
    const readText = vi.fn(async () => "from this device");
    Object.defineProperty(navigator, "clipboard", { value: { readText, writeText: vi.fn(async () => undefined) }, configurable: true });
    await connect();
    flushSync(() => find("[data-computer-clipboard]")!.click());
    flushSync(() => find("[data-computer-actions]")!.click());
    expect(readText, "opening menus never reads the clipboard").not.toHaveBeenCalled();
    client().focus.mockClear();
    flushSync(() => row("clipboard", "Paste from this device").click());
    await settle();
    expect(readText).toHaveBeenCalledTimes(1);
    expect(fixture.pasted).toEqual(["from this device"]);
    expect(find("[data-computer-notice]")!.textContent).toBe("Pasted on the desktop");
    expect(client().focus, "the keyboard goes back to the desktop").toHaveBeenCalledTimes(1);
  });

  it("does not say Pasted when the connection only watches", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { readText: async () => "from this device", writeText: async () => undefined }, configurable: true });
    fixture.viewOnly = true;
    await connect();
    flushSync(() => find("[data-computer-clipboard]")!.click());
    flushSync(() => row("clipboard", "Paste from this device").click());
    await settle();
    expect(fixture.pasted).toEqual([]);
    expect(find("[data-computer-notice]")!.textContent).toBe("You're only watching right now, so nothing was pasted");
  });

  it("Escape closes the Clipboard menu and leaves the page open, then folds the page", async () => {
    await connect();
    flushSync(() => find("[data-computer-clipboard]")!.click());
    expect(document.activeElement, "focus moves into the menu").toBe(row("clipboard", "Copy to this device"));
    escape(document.activeElement!);
    expect(find("[data-computer-clipboard-menu]")).toBeNull();
    expect(document.activeElement, "focus returns to the button").toBe(find("[data-computer-clipboard]"));
    expect(props.onExpandedChange).not.toHaveBeenCalled();

    flushSync(() => find("[data-computer-clipboard]")!.click());
    escape(find("[data-computer-done]")!);
    expect(find("[data-computer-clipboard-menu]"), "Escape from elsewhere on the page closes the menu first").toBeNull();
    expect(props.onExpandedChange).not.toHaveBeenCalled();

    escape(find("[data-computer-done]")!);
    expect(props.onExpandedChange).toHaveBeenCalledWith(false);
  });

  it("Escape closes the actions menu from its button and from a row, back onto the button", async () => {
    await connect();
    const trigger = find("[data-computer-actions]")!;
    flushSync(() => trigger.click());
    expect(trigger.getAttribute("aria-controls")).toBe(find("[data-computer-actions-menu]")!.id);
    expect(document.activeElement).toBe(row("actions", "Keyboard"));
    press("ArrowDown");
    expect(document.activeElement).toBe(row("actions", "Copy to this device"));
    press("ArrowUp");
    press("ArrowUp");
    expect(document.activeElement).toBe(row("actions", "Using the computer"));
    press("Home");
    expect(document.activeElement).toBe(row("actions", "Keyboard"));
    escape(document.activeElement!);
    expect(find("[data-computer-actions-menu]")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.hasAttribute("aria-controls")).toBe(false);

    flushSync(() => trigger.click());
    trigger.focus();
    escape(trigger);
    expect(find("[data-computer-actions-menu]")).toBeNull();
    expect(props.onExpandedChange).not.toHaveBeenCalled();
  });

  it("the Clipboard button closes its own menu", async () => {
    await connect();
    const trigger = find("[data-computer-clipboard]")!;
    const pressButton = () => {
      flushSync(() => { trigger.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
      flushSync(() => trigger.click());
    };
    pressButton();
    expect(find("[data-computer-clipboard-menu]")).not.toBeNull();
    pressButton();
    expect(find("[data-computer-clipboard-menu]")).toBeNull();
    flushSync(() => { trigger.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    flushSync(() => trigger.click());
    flushSync(() => { find("[data-computer-done]")!.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(find("[data-computer-clipboard-menu]"), "a press elsewhere closes it").toBeNull();
  });

  describe("giving control back and answering the bot", () => {
    const help = { botId: "bot-1", threadId: "thread-9", messageId: "m1", site: "example.com", place: "vm" } as const;

    it("I'm done hands control back and sends the bot nothing while it is not waiting", async () => {
      await openSimple();
      expect(find("[data-computer-done]")!.textContent).toBe("I'm done");
      expect(find("[data-computer-answer]")).toBeNull();
      flushSync(() => find("[data-computer-done]")!.click());
      expect(props.onHandBack).toHaveBeenCalledTimes(1);
      expect(fixture.api).toEqual([]);
    });

    it("names the answer while the bot waits, sends it, and folds the page", async () => {
      await openSimple();
      fixture.help = help;
      draw();
      expect(find("[data-computer-status]")!.textContent).toBe("Waiting for you");
      expect(find("[data-computer-done]")).toBeNull();
      expect(find("[data-computer-answer]")!.textContent).toBe("Tell Scout I'm done");
      clockSkew = 1000;
      flushSync(() => find("[data-computer-answer]")!.click());
      await settle();
      expect(fixture.api).toEqual([["/api/bots/bot-1/sign-in-cards/m1/done", { method: "POST", body: '{"threadId":"thread-9"}' }]]);
      expect(props.onExpandedChange).toHaveBeenCalledWith(false);
      expect(props.onHandBack).not.toHaveBeenCalled();
    });

    it("hands control back without answering while the bot waits", async () => {
      await openSimple();
      fixture.help = help;
      draw();
      clockSkew = 1000;
      const handBack = find("[data-computer-hand-back]")!;
      expect(handBack.getAttribute("aria-label")).toBe("Hand control back");
      flushSync(() => handBack.click());
      await settle();
      expect(props.onHandBack).toHaveBeenCalledTimes(1);
      expect(fixture.api).toEqual([]);
    });

    it("ignores a click that was already on its way when the request arrived", async () => {
      await openSimple();
      fixture.help = help;
      draw();
      flushSync(() => find("[data-computer-answer]")!.click());
      await settle();
      expect(fixture.api).toEqual([]);
      expect(props.onExpandedChange).not.toHaveBeenCalled();
      clockSkew = 1000;
      flushSync(() => find("[data-computer-answer]")!.click());
      await settle();
      expect(fixture.api).toHaveLength(1);
    });

    it("says so and stays open when the answer cannot be sent", async () => {
      await openSimple();
      fixture.help = help;
      fixture.apiFails = true;
      draw();
      clockSkew = 1000;
      flushSync(() => find("[data-computer-answer]")!.click());
      await settle();
      expect(fixture.api).toHaveLength(1);
      expect(find("[data-live-desktop] [role='alert']")!.textContent).toBe("Couldn't tell Scout you're done. Try again.");
      expect(props.onExpandedChange).not.toHaveBeenCalled();
      expect(find("[data-computer-answer]")!.hasAttribute("disabled")).toBe(false);
    });
  });
});
