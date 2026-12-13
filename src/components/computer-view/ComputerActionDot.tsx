import type { CSSProperties } from "react";
import type { ComputerActionPoint, Rect } from "@/lib/computer-view";

const PHONE_FRAME_WIDTH = 430;

/** Sizes were measured on a 430pt-wide view; a wider view grows them with it, up to twice. */
export function actionDotScale(frameWidth: number): number {
  return Math.min(Math.max(frameWidth / PHONE_FRAME_WIDTH, 1), 2);
}

/** Where the bot last acted: a still dot whose halo pulses, placed at once with no travel between points. */
export function ComputerActionDot({ point, frame }: { point: ComputerActionPoint; frame: Rect }) {
  if (frame.width <= 0 || frame.height <= 0) return null;
  const style = {
    left: frame.left + point.x * frame.width,
    top: frame.top + point.y * frame.height,
    "--computer-dot-scale": actionDotScale(frame.width),
  } as CSSProperties;
  return (
    <span data-computer-action-dot aria-hidden="true" className="computer-action-dot" style={style}>
      <span key={point.sequence} className="computer-action-dot-halo" />
    </span>
  );
}
