// @vitest-environment happy-dom
import { createElement, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Message } from "@/state/store";

vi.mock("@/lib/cloud-guest", () => ({ useCanWriteIn: () => true, useReactor: () => "user" }));

const { MessageReactions } = await import("./Reactions");
const { HOLD_OPEN_MS, EXIT_MS } = await import("./MessageSpotlight");
const { MessageActions } = await import("./MessageActions");
const { BotEditorStore, initialState } = await import("@/state/store");
const { resetLocalMessageMock, reportLocally, toggleLocalReaction } = await import("@/lib/local-message-mock");
const { StreamingReplyContext } = await import("@/state/live-reply");
const { t } = await import("@/lib/i18n");

const reply: Message = { id: "m2", role: "bot", kind: "text", text: "Here is the plan.", at: 1, turnId: "turn-42" };
const closed = () => new Promise((resolve) => setTimeout(resolve, EXIT_MS + 50));

describe("a message's spotlight in Simple mode", () => {
  let root: Root, host: HTMLElement;
  let dispatch: ReturnType<typeof vi.fn<(action: unknown) => void>>, onReply: ReturnType<typeof vi.fn<() => void>>;
  let fetched: ReturnType<typeof vi.fn<(url: unknown, init?: { body?: unknown }) => Promise<Response>>>;
  type Extra = { streaming?: boolean; style?: Record<string, string>; reactions?: boolean; rows?: number };
  const draw = (message: Message = reply, side: "bot" | "user" = "bot", inBubble: ReactNode = message.text, { streaming = false, style, reactions = true, rows: count = 1 }: Extra = {}) => flushSync(() => root.render(createElement(BotEditorStore, {
    value: { state: initialState, dispatch, flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} },
    children: createElement(StreamingReplyContext, { value: streaming }, Array.from({ length: count }, (_, index) => createElement("div", { key: index, "data-message-row": "" },
      createElement(MessageActions, { side, pointerMenu: false, menu: [{ key: "pin", icon: null, label: "Pin", onSelect: () => {} }] }),
      createElement("div", { "data-chat-bubble": "simple", style }, createElement("div", { className: "chat-text" }, inBubble)),
      reactions && createElement(MessageReactions, { simple: true, threadId: "t1", botId: "pepper", message, bots: [], text: message.text ?? "", side, canReact: true, canPick: side === "bot", onReply })))),
  })));
  const bubble = () => host.querySelector<HTMLElement>("[data-chat-bubble]")!;
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const overlay = () => document.querySelector<HTMLElement>(".message-spotlight")!;
  const holder = () => document.querySelector<HTMLElement>(".message-spotlight-bubble")!;
  const bar = () => document.querySelector<HTMLElement>('[role="toolbar"]')!;
  const menu = () => document.querySelector<HTMLElement>('[role="dialog"] [role="menu"]')!;
  const reactions = () => [...document.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button')];
  const posted = () => fetched.mock.calls.map(([, init]) => init?.body);
  const menuRows = () => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] [role=menuitem]')];
  const rows = () => menuRows().map((row) => row.querySelector(".message-spotlight-label")?.textContent);
  const row = (label: string) => menuRows().find((each) => each.querySelector(".message-spotlight-label")?.textContent === label)!;
  const pointer = (type: string, init: PointerEventInit = {}, target: Element = bubble()) =>
    flushSync(() => { target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, isPrimary: true, pointerType: "touch", ...init })); });
  const wait = (ms: number) => flushSync(() => { vi.advanceTimersByTime(ms); });
  const shiftF10 = (target: Element) => {
    const event = new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true });
    flushSync(() => { target.dispatchEvent(event); });
    return event;
  };
  const boxed = (element: Element, left: number, top: number, width: number, height: number) => {
    element.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) });
  };
  const viewport = (width: number, height: number) => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(width);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(height);
  };
  const measured = (sizes: Record<string, [width: number, height: number]>) => {
    const of = (element: Element) => Object.entries(sizes).find(([name]) => element.classList.contains(name))?.[1] ?? [0, 0];
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) { return of(this)[0]; });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) { return of(this)[1]; });
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(function (this: Element) { return of(this)[1]; });
  };
  const rightClick = (target: Element = bubble()) => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    flushSync(() => { target.dispatchEvent(event); });
    return event;
  };
  const press = (ms: number, pointerType: string) => {
    flushSync(() => { bubble().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, isPrimary: true, pointerType })); });
    flushSync(() => { vi.advanceTimersByTime(ms); });
    flushSync(() => { bubble().dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType })); });
  };

  beforeEach(() => {
    resetLocalMessageMock();
    fetched = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", fetched);
    dispatch = vi.fn<(action: unknown) => void>();
    onReply = vi.fn<() => void>();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    vi.useRealTimers();
    flushSync(() => root.unmount());
    host.remove();
    window.getSelection()?.removeAllRanges();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens on right-click with the server's quick reactions and the grouped actions, and keeps the native menu away", () => {
    draw();
    expect(rightClick().defaultPrevented).toBe(true);
    expect(dialog()?.getAttribute("aria-modal")).toBe("true");
    expect([...document.querySelectorAll('[role="toolbar"] button')].map((button) => button.getAttribute("aria-label")))
      .toEqual([...["Thumbs up: yes, go ahead", "Thumbs down", "Heart", "Laughing", "Celebrate", "Eyes"].map((reaction) => t("chat.spotlight.reactWith", { reaction })), "More emoji"]);
    expect(rows()).toEqual(["Reply", "Mark as unread", "Copy", "Select text", "Copy request ID", "Report", "More actions…"]);
    expect(document.querySelectorAll('[role="menu"] [role="separator"]')).toHaveLength(3);
    expect(row("Report").textContent).toContain("Saved on this device only");
  });

  it("leaves a right-click to media and to anything in the bubble that opens its own menu", () => {
    draw(reply, "bot", createElement("span", { id: "own", onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault() }, "Own menu"));
    expect(rightClick(host.querySelector("#own")!).defaultPrevented).toBe(true);
    expect(dialog()).toBeNull();
    draw(reply, "bot", createElement("img", { alt: "Chart", src: "data:," }));
    expect(rightClick(host.querySelector("img")!).defaultPrevented).toBe(false);
    expect(dialog()).toBeNull();
  });

  it("hides Copy request ID when the message has no turn, and the reactions on a person's own message", () => {
    draw({ ...reply, role: "user", turnId: undefined }, "user");
    rightClick();
    expect(rows()).toEqual(["Reply", "Mark as unread", "Copy", "Select text", "Report", "More actions…"]);
    expect(document.querySelector('[role="toolbar"]')).toBeNull();
  });

  it("offers no reaction, reply, request ID or report on a line the server has not stored", () => {
    draw({ ...reply, id: "local-turns-7" });
    rightClick();
    expect(rows()).toEqual(["Mark as unread", "Copy", "Select text", "More actions…"]);
    expect(document.querySelector('[role="toolbar"]')).toBeNull();
  });

  it("opens from Shift+F10 on the focused row, closes on Escape and gives focus back", async () => {
    draw();
    const action = host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
    action.focus();
    flushSync(() => { action.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true })); });
    expect(dialog()?.contains(document.activeElement)).toBe(true);
    flushSync(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    await closed();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(action);
  });

  it("closes on a click outside and puts focus on the message it lifted", async () => {
    draw();
    rightClick();
    expect(bubble().style.visibility).toBe("hidden");
    flushSync(() => document.querySelector<HTMLElement>(".message-spotlight-backdrop")!.click());
    await closed();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(bubble());
    expect(bubble().style.visibility).toBe("");
  });

  it("closes at once with reduced motion", async () => {
    document.documentElement.dataset.reducedMotion = "true";
    try {
      draw();
      rightClick();
      flushSync(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(dialog()).toBeNull();
    } finally {
      delete document.documentElement.dataset.reducedMotion;
    }
  });

  it("opens after a held touch or pen press, not after a quick one and never for the mouse", () => {
    vi.useFakeTimers();
    draw();
    press(200, "touch");
    expect(dialog()).toBeNull();
    press(HOLD_OPEN_MS + 10, "mouse");
    expect(dialog()).toBeNull();
    press(HOLD_OPEN_MS + 10, "pen");
    expect(dialog()).not.toBeNull();
  });

  it("wires Reply, Mark as unread and More actions to the chat's own actions", async () => {
    draw();
    rightClick();
    flushSync(() => row("Mark as unread").click());
    await closed();
    expect(dispatch).toHaveBeenCalledWith({ type: "markUnread", botId: "pepper" });
    rightClick();
    flushSync(() => row("Reply").click());
    await closed();
    expect(onReply).toHaveBeenCalledTimes(1);
    rightClick();
    flushSync(() => row("More actions…").click());
    await closed();
    expect([...host.querySelectorAll("[role=menuitem]")].map((item) => item.textContent)).toEqual(["Pin"]);
  });

  it("adds the picked reaction as the person's own and takes it off when picked again", () => {
    draw();
    rightClick();
    flushSync(() => document.querySelector<HTMLButtonElement>('[role="toolbar"] button')!.click());
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: "messagePatched", threadId: "t1", message: expect.objectContaining({ reactions: [expect.objectContaining({ emoji: "👍", by: "user" })] }),
    }));
    draw({ ...reply, reactions: [{ emoji: "👍", by: "user", at: 2 }] });
    expect(document.querySelector('[role="toolbar"] button')?.getAttribute("aria-pressed")).toBe("true");
    flushSync(() => document.querySelector<HTMLButtonElement>('[role="toolbar"] button')!.click());
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ message: expect.objectContaining({ reactions: undefined }) }));
  });

  it("shows a bot's reaction to the person's message as a chip under it", () => {
    draw({ ...reply, role: "user", reactions: [{ emoji: "🎉", by: "pepper", name: "Pepper", at: 2 }] }, "user");
    expect(host.querySelector("[data-spotlight-chips] [data-reaction-chip]")?.getAttribute("aria-label")).toBe("Celebrate: Pepper");
  });

  it("keeps a report and a picked extra emoji on this device, and says so before and after", async () => {
    draw();
    rightClick();
    flushSync(() => row("Report").click());
    await closed();
    expect(dispatch).toHaveBeenCalledWith({ type: "notice", notice: { kind: "note", botName: null, text: "Report saved on this device only." } });
    rightClick();
    expect(row("Reported").disabled).toBe(true);
    flushSync(() => document.querySelector<HTMLButtonElement>('[aria-label="More emoji"]')!.click());
    expect(document.querySelector('[role="toolbar"] button')?.getAttribute("aria-label")).toBe("React with 😮");
    flushSync(() => document.querySelector<HTMLButtonElement>('[role="toolbar"] [aria-label="React with 🔥"]')!.click());
    await closed();
    const chip = host.querySelector<HTMLButtonElement>("[data-spotlight-chips] button[data-device-only]");
    expect(chip?.getAttribute("aria-label")).toBe("🔥: you, saved on this device only");
    expect(chip?.querySelector("svg")).not.toBeNull();
    flushSync(() => chip!.click());
    expect(host.querySelector("[data-spotlight-chips]")).toBeNull();
  });

  it("ignores stored state of the wrong shape", () => {
    localStorage.setItem("omb-local-message-mock-v1", JSON.stringify({ reactions: ["🔥"], reports: { m2: true } }));
    draw();
    rightClick();
    expect(row("Report").disabled).toBe(false);
    expect(host.querySelector("[data-spotlight-chips]")).toBeNull();
  });

  it("posts one reaction when the same one is tapped twice", () => {
    draw();
    rightClick();
    const [thumbsUp] = reactions();
    flushSync(() => thumbsUp!.click());
    flushSync(() => thumbsUp!.click());
    expect(posted()).toEqual(['{"emoji":"👍","on":true}']);
    expect(overlay().hasAttribute("inert")).toBe(true);
  });

  it("ignores a second reaction tapped while it closes", () => {
    draw();
    rightClick();
    const [thumbsUp, thumbsDown] = reactions();
    flushSync(() => thumbsUp!.click());
    flushSync(() => thumbsDown!.click());
    expect(posted()).toEqual(['{"emoji":"👍","on":true}']);
  });

  it("ignores a second device-only emoji tapped while it closes", () => {
    draw();
    rightClick();
    flushSync(() => document.querySelector<HTMLButtonElement>('[aria-label="More emoji"]')!.click());
    const fire = document.querySelector<HTMLButtonElement>('[role="toolbar"] [aria-label="React with 🔥"]')!;
    flushSync(() => fire.click());
    flushSync(() => fire.click());
    expect(host.querySelector("[data-spotlight-chips] button[data-device-only]")?.getAttribute("aria-label")).toBe("🔥: you, saved on this device only");
  });

  it("fits a short, narrow window: the copy is capped first, then the menu scrolls inside the window", () => {
    viewport(320, 480);
    measured({ "message-spotlight-bar-more": [296, 136], "message-spotlight-bar": [290, 52], "message-spotlight-menu": [240, 346], "message-spotlight-bubble": [288, 300] });
    draw();
    boxed(host.querySelector("[data-message-row]")!, 16, 300, 288, 40);
    boxed(bubble(), 16, 300, 200, 40);
    rightClick();
    expect([holder().style.left, holder().style.top, holder().style.width, holder().style.height]).toEqual(["16px", "72px", "288px", "72px"]);
    expect(holder().dataset.clipped).toBe("true");
    expect([bar().style.left, bar().style.bottom]).toEqual(["16px", "416px"]);
    expect([menu().style.left, menu().style.top, menu().style.maxHeight]).toEqual(["16px", "152px", "316px"]);

    flushSync(() => document.querySelector<HTMLButtonElement>('[aria-label="More emoji"]')!.click());
    expect([bar().style.left, bar().style.bottom]).toEqual(["12px", "332px"]);
    expect([holder().style.top, holder().style.height]).toEqual(["156px", "72px"]);
    expect([menu().style.top, menu().style.maxHeight]).toEqual(["236px", "232px"]);
  });

  it("keeps the copy at the bubble's own width and place in a wide column, and moves it with a transform", () => {
    viewport(1280, 800);
    measured({ "message-spotlight-bar": [308, 52], "message-spotlight-menu": [240, 346], "message-spotlight-bubble": [120, 40] });
    const animate = vi.spyOn(Element.prototype, "animate");
    draw({ ...reply, role: "user" }, "user");
    boxed(host.querySelector("[data-message-row]")!, 300, 300, 720, 40);
    boxed(bubble(), 900, 300, 120, 40);
    rightClick();
    expect([holder().style.left, holder().style.top, holder().style.width, holder().style.height]).toEqual(["900px", "300px", "120px", "40px"]);
    expect(holder().dataset.clipped).toBe("false");
    expect([menu().style.left, menu().style.top, menu().style.maxHeight]).toEqual(["780px", "348px", "668px"]);
    expect(animate.mock.calls.find(([, options]) => (options as KeyframeAnimationOptions).duration === 270)?.[0])
      .toEqual([{ transform: "translate(0px, 0px) scale(1)", scale: "0.97" }, { transform: "none", scale: "1" }]);
  });

  it("widens the copy to the row in a phone-width column", () => {
    viewport(390, 800);
    measured({ "message-spotlight-bar": [308, 52], "message-spotlight-menu": [240, 346], "message-spotlight-bubble": [358, 40] });
    draw({ ...reply, role: "user" }, "user");
    boxed(host.querySelector("[data-message-row]")!, 16, 300, 358, 40);
    boxed(bubble(), 254, 300, 120, 40);
    rightClick();
    expect([holder().style.left, holder().style.width]).toEqual(["16px", "358px"]);
    expect(menu().style.left).toBe("134px");
  });

  it("keeps a coloured bubble's colours on the copy and off the menu", () => {
    draw({ ...reply, role: "user" }, "user", "Mine", { style: { "--color-ink": "rgb(1, 2, 3)", backgroundColor: "rgb(4, 5, 6)" } });
    rightClick();
    const copy = holder().firstElementChild as HTMLElement;
    expect(copy.style.backgroundColor).toBe("rgb(4, 5, 6)");
    expect(copy.style.getPropertyValue("--color-ink")).toBe("rgb(1, 2, 3)");
    expect(getComputedStyle(row("Copy")).getPropertyValue("--color-ink")).toBe("");
    for (let node: HTMLElement | null = menu(); node; node = node.parentElement) expect(node.style.getPropertyValue("--color-ink")).toBe("");
  });

  it("puts focus in the composer the moment Reply is picked, and leaves it there", async () => {
    const composer = document.createElement("textarea");
    host.append(composer);
    onReply.mockImplementation(() => composer.focus());
    draw();
    const action = host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
    action.focus();
    shiftF10(action);
    flushSync(() => row("Reply").click());
    expect(document.activeElement).toBe(composer);
    expect(overlay().hasAttribute("inert")).toBe(true);
    await closed();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(composer);
  });

  it("gives focus back at once when a row is picked, before the copy has landed", () => {
    draw();
    const action = host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
    action.focus();
    shiftF10(action);
    flushSync(() => row("Copy").click());
    expect(dialog()).not.toBeNull();
    expect(document.activeElement).toBe(action);
  });

  it("stays shut on a reply that is still streaming", () => {
    vi.useFakeTimers();
    draw(reply, "bot", reply.text, { streaming: true });
    expect(rightClick().defaultPrevented).toBe(false);
    expect(dialog()).toBeNull();
    expect(shiftF10(host.querySelector('button[aria-haspopup="menu"]')!).defaultPrevented).toBe(false);
    expect(dialog()).toBeNull();
    press(HOLD_OPEN_MS + 10, "touch");
    expect(dialog()).toBeNull();
  });

  it("leaves Shift+F10 to a link inside the bubble", () => {
    draw(reply, "bot", createElement("a", { href: "#docs" }, "Docs"));
    expect(shiftF10(host.querySelector("a")!).defaultPrevented).toBe(false);
    expect(dialog()).toBeNull();
  });

  it("cancels the hold when the finger moves away, the touch is cancelled or a second finger lands", () => {
    vi.useFakeTimers();
    draw();
    pointer("pointerdown", { clientX: 10, clientY: 10 });
    pointer("pointermove", { clientX: 30, clientY: 10 });
    wait(HOLD_OPEN_MS + 10);
    expect(dialog()).toBeNull();

    pointer("pointerdown");
    pointer("pointercancel");
    wait(HOLD_OPEN_MS + 10);
    expect(dialog()).toBeNull();

    pointer("pointerdown");
    pointer("pointerdown", { isPrimary: false });
    wait(HOLD_OPEN_MS + 10);
    expect(dialog()).toBeNull();

    pointer("pointerdown", { clientX: 10, clientY: 10 });
    pointer("pointermove", { clientX: 15, clientY: 10 });
    wait(HOLD_OPEN_MS + 10);
    expect(dialog()).not.toBeNull();
  });

  it("marks the bubble while a hold is armed and undoes the press when the hold is let go", () => {
    vi.useFakeTimers();
    draw();
    const press = { finished: Promise.resolve(), cancel: vi.fn<() => void>(), reverse: vi.fn<() => void>(), onfinish: null as null | (() => void) };
    bubble().animate = () => press as unknown as Animation;
    pointer("pointerdown");
    expect(bubble().hasAttribute("data-hold-armed")).toBe(true);
    wait(300);
    pointer("pointerup");
    expect(bubble().hasAttribute("data-hold-armed")).toBe(false);
    expect(press.reverse).toHaveBeenCalledTimes(1);
    expect(press.cancel).toHaveBeenCalledTimes(0);
    press.onfinish!();
    expect(press.cancel).toHaveBeenCalledTimes(1);
  });

  it("stays open through the click that ends the hold which opened it", () => {
    vi.useFakeTimers();
    draw();
    pointer("pointerdown");
    wait(HOLD_OPEN_MS + 10);
    pointer("pointerup");
    const backdrop = document.querySelector<HTMLElement>(".message-spotlight-backdrop")!;
    flushSync(() => backdrop.click());
    wait(EXIT_MS + 50);
    expect(dialog()).not.toBeNull();
    pointer("pointerdown", {}, backdrop);
    flushSync(() => backdrop.click());
    wait(EXIT_MS + 50);
    expect(dialog()).toBeNull();
  });

  it("leaves a right-click and a hold to a selection inside the bubble, and opens over a selection elsewhere", () => {
    vi.useFakeTimers();
    draw();
    const elsewhere = document.createElement("p");
    elsewhere.textContent = "Another paragraph";
    host.append(elsewhere);
    window.getSelection()!.selectAllChildren(bubble().querySelector(".chat-text")!);
    expect(rightClick().defaultPrevented).toBe(false);
    expect(dialog()).toBeNull();
    press(HOLD_OPEN_MS + 10, "touch");
    expect(dialog()).toBeNull();
    window.getSelection()!.selectAllChildren(elsewhere);
    expect(rightClick().defaultPrevented).toBe(true);
    expect(dialog()).not.toBeNull();
  });

  it("selects the message's text and leaves the message focused", async () => {
    const composer = document.createElement("textarea");
    host.append(composer);
    draw();
    composer.focus();
    rightClick();
    flushSync(() => row("Select text").click());
    await closed();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.activeElement).toBe(bubble());
    expect(window.getSelection()!.toString()).toBe("Here is the plan.");
  });

  it("shows a still box for media, pauses what was playing and resumes only that", async () => {
    draw(reply, "bot", [createElement("video", { key: "playing", "data-playing": "" }), createElement("audio", { key: "paused" }), createElement("iframe", { key: "frame", title: "Embed" })]);
    const video = host.querySelector("video")!;
    const audio = host.querySelector("audio")!;
    let playing = true;
    Object.defineProperty(video, "paused", { get: () => !playing });
    Object.defineProperty(audio, "paused", { get: () => true });
    video.pause = vi.fn(() => { playing = false; });
    video.play = vi.fn(async () => { playing = true; });
    audio.pause = vi.fn();
    audio.play = vi.fn(async () => {});
    boxed(video, 0, 0, 320, 180);
    rightClick();
    expect(holder().querySelector("video, audio, iframe")).toBeNull();
    const stills = [...holder().querySelectorAll<HTMLElement>(".message-spotlight-still")];
    expect(stills).toHaveLength(3);
    expect([stills[0]!.style.width, stills[0]!.style.height]).toEqual(["320px", "180px"]);
    expect(video.pause).toHaveBeenCalledTimes(1);
    expect(audio.pause).toHaveBeenCalledTimes(0);
    expect(video.play).toHaveBeenCalledTimes(0);
    flushSync(() => document.querySelector<HTMLElement>(".message-spotlight-backdrop")!.click());
    await closed();
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(audio.play).toHaveBeenCalledTimes(0);
  });

  it("listens for right-clicks once for every row, and keeps the native menu off the open overlay", () => {
    const listen = vi.spyOn(window, "addEventListener");
    draw(reply, "bot", reply.text, { rows: 3 });
    expect(listen.mock.calls.filter(([type]) => type === "contextmenu")).toHaveLength(1);
    rightClick();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(rightClick(menu()).defaultPrevented).toBe(true);
  });

  it("makes no network call for a report", async () => {
    const open = vi.spyOn(XMLHttpRequest.prototype, "open");
    const send = vi.spyOn(XMLHttpRequest.prototype, "send");
    draw();
    rightClick();
    flushSync(() => row("Report").click());
    await closed();
    expect(fetched).toHaveBeenCalledTimes(0);
    expect(open).toHaveBeenCalledTimes(0);
    expect(send).toHaveBeenCalledTimes(0);
  });

  it("takes a reaction back off when the server refuses it", async () => {
    fetched.mockImplementation(() => Promise.reject(new Error("offline")));
    draw();
    rightClick();
    flushSync(() => reactions()[0]!.click());
    await closed();
    const patches = dispatch.mock.calls.map(([action]) => action as { type: string; message?: Message }).filter((action) => action.type === "messagePatched");
    expect(patches.map((patch) => patch.message?.reactions?.map((reaction) => reaction.emoji))).toEqual([["👍"], undefined]);
    expect(dispatch).toHaveBeenCalledWith({ type: "error", message: "offline" });
  });

  it("keeps Tab inside while open", () => {
    draw();
    rightClick();
    const last = document.querySelector<HTMLButtonElement>('[role="dialog"] button.sr-only')!;
    last.focus();
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    flushSync(() => { last.dispatchEvent(tab); });
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(reactions()[0]);
    const back = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true });
    flushSync(() => { reactions()[0]!.dispatchEvent(back); });
    expect(document.activeElement).toBe(last);
  });

  it("shows the message again when its row goes away while open", () => {
    draw();
    rightClick();
    expect(bubble().style.visibility).toBe("hidden");
    draw(reply, "bot", reply.text, { reactions: false });
    expect(dialog()).toBeNull();
    expect(bubble().style.visibility).toBe("");
  });

  it("strips ids from the copy", () => {
    draw(reply, "bot", createElement("span", { id: "own" }, "Own text"));
    rightClick();
    expect(holder().textContent).toBe("Own text");
    expect(holder().querySelector("[id]")).toBeNull();
    expect(document.querySelectorAll("#own")).toHaveLength(1);
  });

  it("shows another window's device-only reaction and report when storage changes", () => {
    draw();
    expect(host.querySelector("[data-spotlight-chips]")).toBeNull();
    localStorage.setItem("omb-local-message-mock-v1", JSON.stringify({ reactions: { "t1:m2": ["🚀"] }, reports: ["t1:m2"] }));
    flushSync(() => { window.dispatchEvent(new StorageEvent("storage", { key: "omb-local-message-mock-v1" })); });
    expect(host.querySelector("[data-spotlight-chips] button[data-device-only]")?.getAttribute("aria-label")).toBe("🚀: you, saved on this device only");
    rightClick();
    expect(row("Reported").disabled).toBe(true);
  });

  it("adds to what another window stored instead of writing over it", () => {
    draw();
    localStorage.setItem("omb-local-message-mock-v1", JSON.stringify({ reactions: { "t9:m1": ["🔥"] }, reports: ["t9:m1"] }));
    flushSync(() => toggleLocalReaction("t1:m2", "💡"));
    flushSync(() => reportLocally("t1:m2"));
    expect(JSON.parse(localStorage.getItem("omb-local-message-mock-v1")!))
      .toEqual({ reactions: { "t9:m1": ["🔥"], "t1:m2": ["💡"] }, reports: ["t9:m1", "t1:m2"] });
  });

  it("keeps the newest 500 reports", () => {
    localStorage.setItem("omb-local-message-mock-v1", JSON.stringify({ reactions: {}, reports: Array.from({ length: 500 }, (_, index) => `t:${index}`) }));
    reportLocally("t:new");
    const { reports } = JSON.parse(localStorage.getItem("omb-local-message-mock-v1")!) as { reports: string[] };
    expect(reports).toHaveLength(500);
    expect([reports[0], reports[499]]).toEqual(["t:1", "t:new"]);
  });
});
