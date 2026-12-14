// @vitest-environment happy-dom
import { createElement, useRef } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDesktopTrackpad } from "./use-desktop-trackpad";

type Options = Parameters<typeof useDesktopTrackpad>[1];
type Seen = { event: Event; type: string; clientX: number; clientY: number; button: number; buttons: number; deltaY: number };

const lock = { element: null as Element | null, refuse: false, requests: 0 };
let clock = 0;
let root: Root;
let screen: HTMLDivElement;
let canvas: HTMLCanvasElement;
let seen: Seen[];
let options: Options;
let trackpad: ReturnType<typeof useDesktopTrackpad>;

function Harness(props: Options) {
  const ref = useRef<HTMLElement>(screen);
  trackpad = useDesktopTrackpad(ref, props);
  return null;
}
const draw = (patch: Partial<Options> = {}) => {
  options = { ...options, ...patch };
  flushSync(() => root.render(createElement(Harness, options)));
};
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0)); };
const person = (type: string, init: MouseEventInit & { movementX?: number; movementY?: number } = {}) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, "movementX", { value: init.movementX ?? 0 });
  Object.defineProperty(event, "movementY", { value: init.movementY ?? 0 });
  canvas.dispatchEvent(event);
  return event;
};
const touch = (type: string, fingers: Array<[id: number, x: number, y: number]>) => {
  const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    changedTouches: fingers.map(([identifier, clientX, clientY]) => ({ identifier, clientX, clientY })),
  });
  canvas.dispatchEvent(event);
};
const types = () => seen.map((one) => one.type);

beforeEach(() => {
  lock.element = null;
  lock.refuse = false;
  lock.requests = 0;
  clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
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
      lock.requests += 1;
      if (lock.refuse) return Promise.reject(new Error("refused"));
      lock.element = this;
      document.dispatchEvent(new Event("pointerlockchange"));
      return Promise.resolve();
    },
  });
  screen = document.createElement("div");
  canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => ({ left: 100, top: 50, width: 800, height: 400, right: 900, bottom: 450, x: 100, y: 50, toJSON: () => ({}) });
  screen.append(canvas);
  document.body.append(screen);
  seen = [];
  for (const type of ["mousedown", "mouseup", "mousemove", "wheel"]) {
    canvas.addEventListener(type, (event) => {
      const mouse = event as WheelEvent;
      seen.push({ event, type, clientX: mouse.clientX, clientY: mouse.clientY, button: mouse.button, buttons: mouse.buttons, deltaY: mouse.deltaY });
    });
  }
  root = createRoot(document.createElement("div"));
  options = { enabled: false, connected: true, mouse: true, onLockRefused: vi.fn() };
});
afterEach(() => {
  flushSync(() => root.unmount());
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("trackpad mode with a mouse", () => {
  it("leaves the person's mouse alone while the mode is off", () => {
    draw();
    const down = person("mousedown", { clientX: 5, clientY: 6, buttons: 1 });
    const move = person("mousemove", { movementX: 40 });
    expect(seen.map((one) => one.event)).toEqual([down, move]);
    expect(lock.requests).toBe(0);
    expect(trackpad.pointer).toBeNull();
  });

  it("leaves the person's mouse alone while the desktop is disconnected", () => {
    draw({ enabled: true, connected: false });
    const down = person("mousedown", { clientX: 5, clientY: 6, buttons: 1 });
    const move = person("mousemove", { movementX: 40 });
    expect(seen.map((one) => one.event)).toEqual([down, move]);
    expect(lock.requests).toBe(0);
  });

  it("lets a click through when the lock is refused, and reports the refusal", async () => {
    lock.refuse = true;
    draw({ enabled: true });
    seen = [];
    const down = person("mousedown", { clientX: 5, clientY: 6, buttons: 1 });
    const up = person("mouseup", { clientX: 5, clientY: 6 });
    await settle();
    expect(seen.map((one) => one.event)).toEqual([down, up]);
    expect(down.defaultPrevented).toBe(false);
    expect(lock.requests).toBe(1);
    expect(options.onLockRefused).toHaveBeenCalledWith(true);
  });

  it("moves the arrow and clicks at it once the lock is held", async () => {
    draw({ enabled: true });
    expect(seen.map(({ type, clientX, clientY }) => ({ type, clientX, clientY }))).toEqual([{ type: "mousemove", clientX: 500, clientY: 250 }]);
    flushSync(() => trackpad.requestLock());
    expect(trackpad.locked).toBe(true);
    seen = [];
    clock = 1100;
    const move = person("mousemove", { movementX: 100 });
    const down = person("mousedown", { clientX: 5, clientY: 6, button: 0, buttons: 1 });
    expect(seen.map((one) => one.event)).not.toContain(move);
    expect(seen.map((one) => one.event)).not.toContain(down);
    expect(types()).toEqual(["mousemove", "mousedown"]);
    expect(seen[0]!.clientX).toBeCloseTo(730);
    expect(seen[1]!.clientX).toBeCloseTo(730);
    expect(seen[1]!.clientY).toBe(250);
    expect(seen[1]!.buttons).toBe(1);
    await settle();
    expect(trackpad.pointer!.x).toBeCloseTo(0.7875);
  });

  it("keeps the arrow's place on the desktop when the view is resized", () => {
    draw({ enabled: true });
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
    flushSync(() => trackpad.requestLock());
    seen = [];
    person("mousedown", { button: 0, buttons: 1 });
    expect(seen.map(({ type, clientX, clientY }) => ({ type, clientX, clientY }))).toEqual([{ type: "mousedown", clientX: 200, clientY: 100 }]);
  });

  it("gives the pointer back when the mode turns off, the desktop drops, the view asks and the view unmounts", () => {
    draw({ enabled: true });
    flushSync(() => trackpad.requestLock());
    expect(lock.element).toBe(screen);
    draw({ enabled: false });
    expect(lock.element).toBeNull();

    draw({ enabled: true });
    flushSync(() => trackpad.requestLock());
    expect(lock.element).toBe(screen);
    draw({ connected: false });
    expect(lock.element).toBeNull();

    draw({ connected: true });
    flushSync(() => trackpad.requestLock());
    expect(lock.element).toBe(screen);
    flushSync(() => trackpad.release());
    expect(lock.element).toBeNull();

    flushSync(() => trackpad.requestLock());
    expect(lock.element).toBe(screen);
    flushSync(() => root.unmount());
    expect(lock.element).toBeNull();
    root = createRoot(document.createElement("div"));
  });
});

describe("trackpad mode with fingers", () => {
  beforeEach(() => {
    draw({ enabled: true, mouse: false });
    seen = [];
  });

  it("never asks for the pointer lock", () => {
    touch("touchstart", [[1, 10, 10]]);
    touch("touchend", [[1, 10, 10]]);
    person("mousedown", { buttons: 1 });
    expect(lock.requests).toBe(0);
  });

  it("clicks at the arrow on a one-finger tap", () => {
    touch("touchstart", [[1, 10, 10]]);
    clock = 1050;
    touch("touchend", [[1, 10, 10]]);
    expect(seen.map(({ type, clientX, clientY, button, buttons }) => ({ type, clientX, clientY, button, buttons }))).toEqual([
      { type: "mousedown", clientX: 500, clientY: 250, button: 0, buttons: 1 },
      { type: "mouseup", clientX: 500, clientY: 250, button: 0, buttons: 0 },
    ]);
  });

  it("right-clicks at the arrow on a two-finger tap", () => {
    touch("touchstart", [[1, 10, 10]]);
    touch("touchstart", [[2, 60, 10]]);
    clock = 1050;
    touch("touchend", [[1, 10, 10]]);
    touch("touchend", [[2, 60, 10]]);
    expect(seen.map(({ type, button, buttons }) => ({ type, button, buttons }))).toEqual([
      { type: "mousedown", button: 2, buttons: 2 },
      { type: "mouseup", button: 2, buttons: 0 },
    ]);
  });

  it("scrolls on a two-finger drag, without moving the arrow", () => {
    touch("touchstart", [[1, 100, 100], [2, 200, 100]]);
    clock = 1100;
    touch("touchmove", [[1, 100, 60], [2, 200, 60]]);
    expect(seen.map(({ type, deltaY }) => ({ type, deltaY }))).toEqual([{ type: "wheel", deltaY: 40 }]);
    clock = 1900;
    touch("touchend", [[1, 100, 60], [2, 200, 60]]);
    expect(types()).toEqual(["wheel"]);
  });

  it("drags on a tap followed at once by a held move", () => {
    touch("touchstart", [[1, 10, 10]]);
    clock = 1050;
    touch("touchend", [[1, 10, 10]]);
    clock = 1200;
    touch("touchstart", [[1, 10, 10]]);
    clock = 1300;
    touch("touchmove", [[1, 20, 10]]);
    clock = 1900;
    touch("touchend", [[1, 20, 10]]);
    expect(seen.map(({ type, buttons }) => ({ type, buttons }))).toEqual([
      { type: "mousedown", buttons: 1 },
      { type: "mouseup", buttons: 0 },
      { type: "mousedown", buttons: 1 },
      { type: "mousemove", buttons: 0 },
      { type: "mouseup", buttons: 0 },
    ]);
    expect(seen[3]!.clientX).toBeCloseTo(509.5);
  });

  it("only moves the arrow on a slow one-finger drag", () => {
    touch("touchstart", [[1, 10, 10]]);
    clock = 1400;
    touch("touchmove", [[1, 50, 10]]);
    clock = 1900;
    touch("touchend", [[1, 50, 10]]);
    expect(types()).toEqual(["mousemove"]);
  });
});
