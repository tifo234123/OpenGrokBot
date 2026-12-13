import { useSyncExternalStore } from "react";

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Size {
  left: number;
  top: number;
}

/** A point on the bot's desktop as fractions of its width and height, 0 to 1. */
export interface DesktopPoint {
  x: number;
  y: number;
}

/** Where `content` sits when it is scaled to fit inside `box` without cropping, centred. */
export function containRect(box: Size, content: Size): Rect {
  if (box.width <= 0 || box.height <= 0 || content.width <= 0 || content.height <= 0) return { left: 0, top: 0, width: 0, height: 0 };
  const scale = Math.min(box.width / content.width, box.height / content.height);
  const width = content.width * scale;
  const height = content.height * scale;
  return { left: (box.width - width) / 2, top: (box.height - height) / 2, width, height };
}

const TRACKPAD_MIN_GAIN = 0.8;
const TRACKPAD_MAX_GAIN = 3;
const TRACKPAD_GAIN_PER_SPEED = 1.5;

/** Pointer gain for a movement of `distance` px over `elapsedMs`: slow moves stay precise, fast ones cover ground. */
export function trackpadGain(distance: number, elapsedMs: number): number {
  const speed = distance / Math.max(elapsedMs, 1);
  return Math.min(TRACKPAD_MAX_GAIN, TRACKPAD_MIN_GAIN + speed * TRACKPAD_GAIN_PER_SPEED);
}

/** The trackpad pointer after a relative move, in the desktop's own pixels, pinned at its edges. */
export function moveTrackpadPointer(from: DesktopPoint, delta: { dx: number; dy: number; elapsedMs: number }, desktop: Size): DesktopPoint {
  const gain = trackpadGain(Math.hypot(delta.dx, delta.dy), delta.elapsedMs);
  return {
    x: Math.min(Math.max(from.x + delta.dx * gain, 0), Math.max(desktop.width - 1, 0)),
    y: Math.min(Math.max(from.y + delta.dy * gain, 0), Math.max(desktop.height - 1, 0)),
  };
}

export interface ComputerActionPoint extends DesktopPoint {
  /** Grows by one for every action, so the halo pulses again even at the same spot. */
  sequence: number;
}

const actionPoints = new Map<string, ComputerActionPoint>();
const listeners = new Set<() => void>();

/** Where the bot last acted on its desktop. The server does not report desktop action points yet: today only the dev
 * preview calls this, so the live view shows no dot until a source does. */
export function noteComputerActionPoint(botId: string, point: DesktopPoint | null): void {
  if (point) actionPoints.set(botId, { x: point.x, y: point.y, sequence: (actionPoints.get(botId)?.sequence ?? 0) + 1 });
  else actionPoints.delete(botId);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readComputerActionPoint(botId: string | undefined): ComputerActionPoint | null {
  return botId ? actionPoints.get(botId) ?? null : null;
}

export function useComputerActionPoint(botId: string | undefined): ComputerActionPoint | null {
  return useSyncExternalStore(subscribe, () => readComputerActionPoint(botId));
}
