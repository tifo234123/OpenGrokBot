import { useEffect, useState, type CSSProperties } from "react";
import { MARK_DRAW_MS, MARK_FADE_MS, MARK_HOLD_MS, type PcMark, type PcShownMark } from "@/lib/pc-screen";

/** The stage the marks are drawn in: the picture's fractions times this, stretched to the picture. */
export const MARK_SPACE = 1000;

const n = (value: number) => Math.round(value * 10) / 10;

/** The stroke of a mark, in MARK_SPACE units: a hand-drawn ring that overlaps where it began, a rounded box, a line
 * that sags a little, an arrow whose head is drawn last. One subpath each, since a dash pattern restarts at every
 * subpath and the draw-in is a dash. */
export function markPath(mark: PcMark): string {
  const S = MARK_SPACE;
  if (!("toX" in mark)) {
    const pad = mark.kind === "circle" ? 0.14 : 0.06;
    const w = mark.width * S, h = mark.height * S;
    const left = mark.x * S - w * pad, top = mark.y * S - h * pad, right = (mark.x + mark.width) * S + w * pad, bottom = (mark.y + mark.height) * S + h * pad;
    if (mark.kind === "box") {
      const r = n(Math.min(12, (right - left) / 4, (bottom - top) / 4));
      return `M${n(left + r)} ${n(top)} H${n(right - r)} Q${n(right)} ${n(top)} ${n(right)} ${n(top + r)} V${n(bottom - r)} Q${n(right)} ${n(bottom)} ${n(right - r)} ${n(bottom)} H${n(left + r)} Q${n(left)} ${n(bottom)} ${n(left)} ${n(bottom - r)} V${n(top + r)} Q${n(left)} ${n(top)} ${n(left + r)} ${n(top)} Z`;
    }
    const cx = (left + right) / 2, cy = (top + bottom) / 2, rx = (right - left) / 2, ry = (bottom - top) / 2;
    const at = (turn: number, grow = 1) => {
      const angle = -Math.PI * 0.75 + turn * Math.PI * 2;
      return `${n(cx + Math.cos(angle) * rx * grow)} ${n(cy + Math.sin(angle) * ry * grow)}`;
    };
    return `M${at(0, 0.94)} C${at(0.12)} ${at(0.2)} ${at(0.25)} S${at(0.45)} ${at(0.5)} S${at(0.7)} ${at(0.75)} S${at(0.95, 1.02)} ${at(1.08, 1.04)}`;
  }
  const x1 = mark.x * S, y1 = mark.y * S, x2 = mark.toX * S, y2 = mark.toY * S;
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  if (mark.kind === "underline") {
    const sag = Math.min(8, length * 0.04);
    const nx = -(y2 - y1) / length, ny = (x2 - x1) / length;
    return `M${n(x1)} ${n(y1)} Q${n((x1 + x2) / 2 - nx * sag)} ${n((y1 + y2) / 2 - ny * sag)} ${n(x2)} ${n(y2)}`;
  }
  const head = Math.min(22, length * 0.35);
  const ux = (x2 - x1) / length, uy = (y2 - y1) / length;
  const wing = (side: 1 | -1) => `${n(x2 - ux * head + -uy * head * 0.6 * side)} ${n(y2 - uy * head + ux * head * 0.6 * side)}`;
  return `M${n(x1)} ${n(y1)} L${n(x2)} ${n(y2)} L${wing(1)} L${n(x2)} ${n(y2)} L${wing(-1)}`;
}

export type MarkPhase = "draw" | "hold" | "fade";

/** Where a mark is in its life `elapsed` ms after it arrived; null once it is gone. */
export function markPhase(elapsed: number): MarkPhase | null {
  if (elapsed < MARK_DRAW_MS) return "draw";
  if (elapsed < MARK_DRAW_MS + MARK_HOLD_MS) return "hold";
  if (elapsed < MARK_DRAW_MS + MARK_HOLD_MS + MARK_FADE_MS) return "fade";
  return null;
}

const nextChange = (elapsed: number) =>
  [MARK_DRAW_MS, MARK_DRAW_MS + MARK_HOLD_MS, MARK_DRAW_MS + MARK_HOLD_MS + MARK_FADE_MS].find((edge) => edge > elapsed);

/** The bot's marks over the picture, in its colour, each drawn in, held and faded out on its own clock. */
export function ScreenMarks({ marks, color, compact = false, now = Date.now }: {
  marks: readonly PcShownMark[];
  color: string;
  compact?: boolean;
  now?: () => number;
}) {
  const [, setTick] = useState(0);
  const clock = now();
  const live = marks.map((shown) => {
    const elapsed = Math.max(0, clock - shown.at);
    return { shown, phase: markPhase(elapsed), wait: (nextChange(elapsed) ?? elapsed) - elapsed };
  }).filter((one) => one.phase !== null);
  const soonest = live.length ? Math.min(...live.map((one) => one.wait)) : null;
  useEffect(() => {
    if (soonest === null) return;
    const timer = setTimeout(() => setTick((tick) => tick + 1), soonest);
    return () => clearTimeout(timer);
  }, [soonest, clock]);
  if (!live.length) return null;
  return (
    <svg className="pc-marks" data-compact={compact || undefined} viewBox={`0 0 ${MARK_SPACE} ${MARK_SPACE}`} preserveAspectRatio="none" aria-hidden="true"
      style={{ "--pc-mark": color } as CSSProperties}>
      {live.map(({ shown, phase }) => (
        <path key={shown.id} d={markPath(shown.mark)} pathLength={1} vectorEffect="non-scaling-stroke" className="pc-mark"
          data-pc-mark={shown.mark.kind} data-mark-phase={phase} />
      ))}
    </svg>
  );
}
