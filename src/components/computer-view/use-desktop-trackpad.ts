import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { moveTrackpadPointer, type DesktopPoint, type Rect } from "@/lib/computer-view";

const TAP_MAX_MS = 250;
const TAP_SLOP_PX = 6;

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

/**
 * Trackpad mode over noVNC's canvas: the person's mouse (held by pointer lock) or one finger moves an arrow relatively,
 * with acceleration, and clicks land where the arrow is. noVNC reads every pointer from a mouse event's client
 * position on its canvas (noVNC 1.7 `_handleMouse`), so the person's own events are stopped before they reach it and
 * sent on again at the arrow.
 */
export function useDesktopTrackpad(screenRef: RefObject<HTMLElement | null>, { enabled, connected }: { enabled: boolean; connected: boolean }) {
  const [pointer, setPointer] = useState<DesktopPoint | null>(null);
  const [locked, setLocked] = useState(false);
  const position = useRef<DesktopPoint | null>(null);

  const place = useCallback((next: DesktopPoint) => {
    position.current = next;
    setPointer(next);
    const canvas = desktopCanvas(screenRef.current);
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, cancelable: true, clientX: bounds.left + next.x, clientY: bounds.top + next.y }));
  }, [screenRef]);

  const recentre = useCallback(() => {
    const canvas = desktopCanvas(screenRef.current);
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    place({ x: bounds.width / 2, y: bounds.height / 2 });
  }, [place, screenRef]);

  useEffect(() => {
    const screen = screenRef.current;
    if (!enabled || !connected || !screen) {
      position.current = null;
      setPointer(null);
      return;
    }
    if (!position.current) recentre();
    const controller = new AbortController();
    const { signal } = controller;
    const canvas = () => desktopCanvas(screen);
    const size = () => {
      const bounds = canvas()?.getBoundingClientRect();
      return { width: bounds?.width ?? 0, height: bounds?.height ?? 0 };
    };
    const isLocked = () => document.pointerLockElement === screen;
    let lastMove = performance.now();
    const moveBy = (dx: number, dy: number) => {
      const now = performance.now();
      const from = position.current ?? { x: size().width / 2, y: size().height / 2 };
      place(moveTrackpadPointer(from, { dx, dy, elapsedMs: now - lastMove }, size()));
      lastMove = now;
    };
    const send = (type: "mousedown" | "mouseup", button: number, buttons: number) => {
      const target = canvas();
      const at = position.current;
      if (!target || !at) return;
      const bounds = target.getBoundingClientRect();
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button, buttons, clientX: bounds.left + at.x, clientY: bounds.top + at.y }));
    };

    const onMouse = (event: MouseEvent) => {
      if (!event.isTrusted) return;
      event.stopPropagation();
      event.preventDefault();
      if (!isLocked()) {
        if (event.type === "mousedown") void screen.requestPointerLock?.();
        return;
      }
      if (event.type === "mousemove") moveBy(event.movementX, event.movementY);
      else if (event.type === "mousedown" || event.type === "mouseup") send(event.type, event.button, event.buttons);
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.isTrusted || !isLocked()) return;
      event.stopPropagation();
      event.preventDefault();
      const target = canvas();
      const at = position.current;
      if (!target || !at) return;
      const bounds = target.getBoundingClientRect();
      target.dispatchEvent(new WheelEvent("wheel", {
        bubbles: true, cancelable: true, deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode,
        clientX: bounds.left + at.x, clientY: bounds.top + at.y,
      }));
    };

    let touch: { id: number; x: number; y: number; startedAt: number; travelled: number } | null = null;
    const onTouch = (event: TouchEvent) => {
      if (!event.isTrusted) return;
      event.stopPropagation();
      event.preventDefault();
      const first = event.changedTouches[0];
      if (!first) return;
      if (event.type === "touchstart") {
        if (!touch) touch = { id: first.identifier, x: first.clientX, y: first.clientY, startedAt: performance.now(), travelled: 0 };
        lastMove = performance.now();
        return;
      }
      const current = Array.from(event.changedTouches).find((one) => one.identifier === touch?.id);
      if (!touch || !current) return;
      if (event.type === "touchmove") {
        const dx = current.clientX - touch.x;
        const dy = current.clientY - touch.y;
        touch = { ...touch, x: current.clientX, y: current.clientY, travelled: touch.travelled + Math.hypot(dx, dy) };
        moveBy(dx, dy);
        return;
      }
      if (event.type === "touchend" && touch.travelled < TAP_SLOP_PX && performance.now() - touch.startedAt < TAP_MAX_MS) {
        send("mousedown", 0, 1);
        send("mouseup", 0, 0);
      }
      touch = null;
    };

    const options = { capture: true, signal, passive: false } as const;
    for (const type of ["mousedown", "mouseup", "mousemove", "click", "contextmenu"] as const) screen.addEventListener(type, onMouse, options);
    screen.addEventListener("wheel", onWheel, options);
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) screen.addEventListener(type, onTouch, options);
    const onLockChange = () => setLocked(isLocked());
    document.addEventListener("pointerlockchange", onLockChange, { signal });
    return () => {
      controller.abort();
      if (isLocked()) document.exitPointerLock();
      setLocked(false);
    };
  }, [enabled, connected, screenRef, place, recentre]);

  return { pointer, locked, recentre };
}
