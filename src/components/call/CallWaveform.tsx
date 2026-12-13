import type { CSSProperties } from "react";

/** Each slot's height at full volume: tallest in the middle, uneven so it reads as a voice. */
const WEIGHTS = [0.2, 0.3, 0.45, 0.35, 0.6, 0.5, 0.8, 0.65, 1, 0.75, 0.9, 0.55, 0.7, 0.4, 0.5, 0.3, 0.2];
const HEARD_FROM = 0.06;

export type CallWaveMode = "quiet" | "level" | "speaking";

/** `level` is the measured loudness, 0 to 1, or null when only the fact of speaking is known (a voice the page plays
 * without measuring it). */
export function callWaveMode(level: number | null, speaking: boolean): CallWaveMode {
  if (level !== null && level >= HEARD_FROM) return "level";
  return speaking && level === null ? "speaking" : "quiet";
}

/** A row of dots that rise into bars with the voice on the call. */
export function CallWaveform({ level, speaking, muted = false }: { level: number | null; speaking: boolean; muted?: boolean }) {
  const mode = muted ? "quiet" : callWaveMode(level, speaking);
  return (
    <span
      aria-hidden="true"
      data-wave={mode}
      data-call-level={(mode === "level" ? level ?? 0 : 0).toFixed(2)}
      data-muted={muted || undefined}
      className="call-wave min-w-[5.5rem] flex-1"
      style={{ "--call-wave-level": mode === "level" ? Math.sqrt(Math.min(1, level ?? 0)).toFixed(2) : "0" } as CSSProperties}
    >
      {WEIGHTS.map((weight, index) => (
        <span key={index} style={{ "--call-wave-weight": weight, "--call-wave-index": index } as CSSProperties} />
      ))}
    </span>
  );
}
