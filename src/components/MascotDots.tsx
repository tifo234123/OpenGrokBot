import { useLayoutEffect, useRef, useState, type AnimationEvent, type CSSProperties, type ReactNode } from "react";
import { botAccentPalette, SKIN_INK, type AccentBot } from "@/lib/bot-accent";
import { reducedMotion } from "./MenuMotion";

/** The mascot size the motion was measured at; every length below scales with the drawn size. */
export const MASCOT_PX = 37;
export const DOT_REST_PX = 8.5;
export const DOT_PEAK_PX = 11.5;
export const DOT_PITCH_PX = 13;
export const DOT_DIM = 0.55;
export const GLANCE_MS = 250;
/** The morph starts this long after the row appears, while the glance is still settling. */
export const GLANCE_LEAD_MS = 230;
export const MORPH_MS = 240;
export const UNMORPH_MS = 250;
export const WAVE_MS = 1550;
/** When each dot is brightest within one wave, from the moment the morph lands. */
export const WAVE_PEAKS_MS = { centre: 0, right: 500, left: 1000 } as const;
/** Where the wave keyframes put the peak: one rise before it, one decay after. */
export const WAVE_RISE_MS = 300;

export type MascotDotsPhase = "face" | "glance" | "to-dots" | "dots" | "to-face";

/** The phase a morph lands on, and the phase that plays toward it. */
const LANDS: Record<MascotDotsPhase, MascotDotsPhase> = { face: "face", glance: "dots", "to-dots": "dots", dots: "dots", "to-face": "face" };
const MOVING = new Set<MascotDotsPhase>(["glance", "to-dots", "to-face"]);
const ENDS: Partial<Record<MascotDotsPhase, { name: string; next: MascotDotsPhase }>> = {
  glance: { name: "md-glance-lead", next: "to-dots" },
  "to-dots": { name: "md-core-in", next: "dots" },
  "to-face": { name: "md-core-out", next: "face" },
};

/** The phase to show when the wanted state changes. A change that arrives mid-morph jumps straight to its end. */
export function nextPhase(current: MascotDotsPhase, dots: boolean, glance: boolean): MascotDotsPhase {
  if (LANDS[current] === (dots ? "dots" : "face")) return current;
  if (MOVING.has(current)) return dots ? "dots" : "face";
  if (dots) return glance ? "glance" : "to-dots";
  return "to-face";
}

/** A wave dot's animation delay, so the dot peaks `peakMs` after the wave starts. */
export function waveDelayMs(peakMs: number): number {
  const delay = peakMs - WAVE_RISE_MS;
  return delay > 0 ? delay - WAVE_MS : delay;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const c = ((n >> shift) & 0xff) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

/** The dots' colour: the bot's own, unless it is so dark or so light that a dimmed dot would vanish on one skin, where
 * half the skin's ink is mixed in. */
export function dotColor(bot: AccentBot): string {
  const palette = botAccentPalette(bot);
  if (!palette || palette === SKIN_INK) return "var(--color-ink)";
  const light = luminance(palette);
  return light < 0.03 || light > 0.8 ? `color-mix(in srgb, ${palette} 50%, var(--color-ink))` : palette;
}

/** A mascot that morphs into three dots in the bot's colour and back. With `glance` it first looks up and to the right,
 * as the working row does when it appears. `children` is the mascot itself, drawn at `size`; `off` draws it alone. */
export function MascotDots({ dots, size = MASCOT_PX, color, glance = false, off = false, children, className }: {
  dots: boolean;
  off?: boolean;
  size?: number;
  color: string;
  glance?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [phase, setPhase] = useState<MascotDotsPhase>(() => dots ? (glance && !reducedMotion() ? "glance" : "dots") : "face");
  const wanted = useRef(dots);
  useLayoutEffect(() => {
    if (wanted.current === dots) return;
    wanted.current = dots;
    setPhase((current) => reducedMotion() ? (dots ? "dots" : "face") : nextPhase(current, dots, false));
  }, [dots]);
  const [glanced, setGlanced] = useState(false);
  const onAnimationEnd = (event: AnimationEvent) => {
    const end = ENDS[phase];
    if (!end || event.animationName !== end.name) return;
    setGlanced(phase === "glance");
    setPhase(end.next);
  };
  if (off) return children;
  const scale = size / MASCOT_PX;
  const style = { "--md-size": `${size}px`, "--md-scale": scale, "--md-dot": color } as CSSProperties;
  const showFace = phase !== "dots";
  const showDots = phase !== "face" && phase !== "glance";
  return (
    <span data-mascot-dots={phase} data-md-glanced={phase === "to-dots" && glanced ? "" : undefined} onAnimationEnd={onAnimationEnd} className={["mascot-dots", className].filter(Boolean).join(" ")} style={style}>
      {showFace && <span data-md-face="" className="md-face">{children}</span>}
      {phase === "glance" && <span aria-hidden="true" className="md-lead" />}
      {showDots && (
        <span aria-hidden="true" className="md-dots">
          <span data-md-dot="left" className="md-dot" style={{ "--md-delay": `${waveDelayMs(WAVE_PEAKS_MS.left)}ms`, "--md-side": -1 } as CSSProperties} />
          <span data-md-dot="right" className="md-dot" style={{ "--md-delay": `${waveDelayMs(WAVE_PEAKS_MS.right)}ms`, "--md-side": 1 } as CSSProperties} />
          <span data-md-dot="centre" className="md-dot md-core" style={{ "--md-delay": `${waveDelayMs(WAVE_PEAKS_MS.centre)}ms`, "--md-side": 0 } as CSSProperties} />
        </span>
      )}
    </span>
  );
}
