import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { moveTrackpadPointer, type DesktopPoint, type Rect } from "@/lib/computer-view";
import { TOUCH_SCREEN, useMediaQuery } from "@/lib/use-media-query";

const TAP_MAX_MS = 250;
const TAP_SLOP_PX = 6;
const DRAG_AFTER_TAP_MS = 300;
const CENTRE: DesktopPoint = { x: 0.5, y: 0.5 };

function desktopCanvas(screen: HTMLElement | null): HTMLCanvasElement | null {
  return screen?.querySelector("canvas") ?? null;
}

/** Where noVNC drew the desktop inside `screen`, kept current as either resizes. */
export function useDesktopFrame(screenRef: RefObject<HTMLElement | null>, connected: boolean): Rect | null {
  const [frame, setFrame] = useState<Rect | null>(null);
  useEffect(() => {
    const screen = screenRef.current;
    const canvas = desktopCanvas(screen);
    if (!connected || !screen || !canvas) {
      setFrame(null);
      return;
    }
    const measure = () => {
      const outer = screen.getBoundingClientRect();
      const inner = canvas.getBoundingClientRect();
      setFrame({ left: inner.left - outer.left, top: inner.top - outer.top, width: inner.width, height: inner.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(screen);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [screenRef, connected]);
  return frame;
}

/** What drives trackpad mode here: a finger, a mouse the browser can lock, or nothing. */
export function useTrackpadInput(): "touch" | "mouse" | null {
  const touch = useMediaQuery(TOUCH_SCREEN);
  if (touch) return "touch";
  return typeof Element !== "undefined" && typeof Element.prototype.requestPointerLock === "function" ? "mouse" : null;
}

/**
 * Trackpad mode over noVNC's canvas: the person's mouse (while pointer lock holds it) or their fingers move an arrow
 * relatively, with acceleration, and clicks land where the arrow is. noVNC reads every pointer from a mouse event's
 * client position on its canvas (noVNC 1.7 `_handleMouse`), so the person's own events are stopped before they reach
 * it and sent on again at the arrow. A mouse that is not locked is left alone.
 */
export function useDesktopTrackpad(screenRef: RefObject<HTMLElement | null>, { enabled, connected, mouse, onLockRefused }: {
  enabled: boolean;
  connected: boolean;
  /** The person drives with a mouse, which needs the pointer lock; fingers never do. */
  mouse: boolean;
  /** The browser or the app would not lock the pointer. `neverHeld`: it has not once been locked in this view. */
  onLockRefused: (neverHeld: boolean) => void;
}) {
  const [pointer, setPointer] = useState<DesktopPoint | null>(null);
  const [locked, setLocked] = useState(false);
  const position = useRef<DesktopPoint | null>(null);
  const sent = useRef(new WeakSet<Event>());
  const everLocked = useRef(false);
  const refused = useRef(onLockRefused);
  refused.current = onLockRefused;

  const dispatch = useCallback((event: Event) => {
    sent.current.add(event);
    desktopCanvas(screenRef.current)?.dispatchEvent(event);
  }, [screenRef]);

  const at = useCallback((point: DesktopPoint) => {
    const bounds = desktopCanvas(screenRef.current)?.getBoundingClientRect();
    if (!bounds) return { clientX: 0, clientY: 0 };
    return {
      clientX: bounds.left + Math.min(point.x * bounds.width, Math.max(bounds.width - 1, 0)),
      clientY: bounds.top + Math.min(point.y * bounds.height, Math.max(bounds.height - 1, 0)),
    };
  }, [screenRef]);

  const place = useCallback((next: DesktopPoint) => {
    position.current = next;
    setPointer(next);
    dispatch(new MouseEvent("mousemove", { bubbles: true, cancelable: true, ...at(next) }));
  }, [at, dispatch]);

  const recentre = useCallback(() => place(CENTRE), [place]);

  const requestLock = useCallback(() => {
    const screen = screenRef.current;
    if (!screen || document.pointerLockElement === screen) return;
    const refuse = () => refused.current(!everLocked.current);
    if (typeof screen.requestPointerLock !== "function") return refuse();
    try {
      // requestPointerLock returned nothing before Chromium 92; such engines report a refusal only as `pointerlockerror`.
      Promise.resolve(screen.requestPointerLock()).catch(refuse);
    } catch {
      refuse();
    }
  }, [screenRef]);

  const release = useCallback(() => {
    if (screenRef.current && document.pointerLockElement === screenRef.current) document.exitPointerLock();
  }, [screenRef]);

  useEffect(() => {
    const screen = screenRef.current;
    if (!enabled || !connected || !screen) {
      position.current = null;
      setPointer(null);
      return;
    }
    if (!position.current) place(CENTRE);
    const controller = new AbortController();
    const { signal } = controller;
    const viewSize = () => {
      const bounds = desktopCanvas(screen)?.getBoundingClientRect();
      return { width: bounds?.width ?? 0, height: bounds?.height ?? 0 };
    };
    const isLocked = () => document.pointerLockElement === screen;
    let lastMove = performance.now();
    const moveBy = (dx: number, dy: number) => {
      const now = performance.now();
      place(moveTrackpadPointer(position.current ?? CENTRE, { dx, dy, elapsedMs: now - lastMove }, viewSize()));
      lastMove = now;
    };
    const press = (type: "mousedown" | "mouseup", button: number, buttons: number) => {
      if (position.current) dispatch(new MouseEvent(type, { bubbles: true, cancelable: true, button, buttons, ...at(position.current) }));
    };
    const click = (button: number, buttons: number) => {
      press("mousedown", button, buttons);
      press("mouseup", button, 0);
    };
    const scroll = (source: { deltaX: number; deltaY: number; deltaMode: number }) => {
      if (position.current) dispatch(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: source.deltaX, deltaY: source.deltaY, deltaMode: source.deltaMode, ...at(position.current) }));
    };

    const onMouse = (event: MouseEvent) => {
      if (sent.current.has(event)) return;
      if (!isLocked()) {
        if (event.type === "mousedown") requestLock();
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      if (event.type === "mousemove") moveBy(event.movementX, event.movementY);
      else if (event.type === "mousedown" || event.type === "mouseup") press(event.type, event.button, event.buttons);
    };
    const onWheel = (event: WheelEvent) => {
      if (sent.current.has(event) || !isLocked()) return;
      event.stopPropagation();
      event.preventDefault();
      scroll(event);
    };

    const fingers = new Map<number, { x: number; y: number }>();
    let gesture: { startedAt: number; travelled: number; most: number; dragging: boolean } | null = null;
    let lastTapAt = Number.NEGATIVE_INFINITY;
    const onTouch = (event: TouchEvent) => {
      event.stopPropagation();
      event.preventDefault();
      const now = performance.now();
      const changed = Array.from(event.changedTouches);
      if (event.type === "touchstart") {
        for (const one of changed) fingers.set(one.identifier, { x: one.clientX, y: one.clientY });
        if (!gesture) {
          const dragging = now - lastTapAt < DRAG_AFTER_TAP_MS;
          gesture = { startedAt: now, travelled: 0, most: fingers.size, dragging };
          if (dragging) press("mousedown", 0, 1);
        } else {
          gesture.most = Math.max(gesture.most, fingers.size);
          if (gesture.dragging) {
            press("mouseup", 0, 0);
            gesture.dragging = false;
          }
        }
        lastMove = now;
        return;
      }
      if (!gesture) return;
      if (event.type === "touchmove") {
        let dx = 0;
        let dy = 0;
        for (const one of changed) {
          const from = fingers.get(one.identifier);
          if (!from) continue;
          dx += one.clientX - from.x;
          dy += one.clientY - from.y;
          fingers.set(one.identifier, { x: one.clientX, y: one.clientY });
        }
        dx /= Math.max(fingers.size, 1);
        dy /= Math.max(fingers.size, 1);
        gesture.travelled += Math.hypot(dx, dy);
        if (gesture.most === 1) moveBy(dx, dy);
        else if (gesture.most === 2) scroll({ deltaX: -dx, deltaY: -dy, deltaMode: 0 });
        return;
      }
      for (const one of changed) fingers.delete(one.identifier);
      if (fingers.size > 0) return;
      const tapped = event.type === "touchend" && gesture.travelled < TAP_SLOP_PX && now - gesture.startedAt < TAP_MAX_MS;
      if (gesture.dragging) press("mouseup", 0, 0);
      else if (tapped && gesture.most === 1) {
        click(0, 1);
        lastTapAt = now;
      } else if (tapped && gesture.most === 2) click(2, 2);
      if (gesture.dragging || !tapped || gesture.most !== 1) lastTapAt = Number.NEGATIVE_INFINITY;
      gesture = null;
    };

    const options = { capture: true, signal, passive: false } as const;
    if (mouse) {
      for (const type of ["mousedown", "mouseup", "mousemove", "click", "contextmenu"] as const) screen.addEventListener(type, onMouse, options);
      screen.addEventListener("wheel", onWheel, options);
    }
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) screen.addEventListener(type, onTouch, options);
    const onLockChange = () => {
      if (isLocked()) everLocked.current = true;
      setLocked(isLocked());
    };
    onLockChange();
    document.addEventListener("pointerlockchange", onLockChange, { signal });
    document.addEventListener("pointerlockerror", () => refused.current(!everLocked.current), { signal });
    return () => {
      controller.abort();
      if (isLocked()) document.exitPointerLock();
      setLocked(false);
    };
  }, [enabled, connected, mouse, screenRef, place, at, dispatch, requestLock]);

  return { pointer, locked, recentre, requestLock, release };
}
