import type { CSSProperties } from "react";

const HEARD_FROM = 0.06;

export type CallWaveMode = "quiet" | "level" | "speaking";

/** `level` is the measured loudness, 0 to 1, or null when only the fact of speaking is known (a voice the page plays
 * without measuring it). */
export function callWaveMode(level: number | null, speaking: boolean): CallWaveMode {
  if (level !== null && level >= HEARD_FROM) return "level";
  return speaking && level === null ? "speaking" : "quiet";
}

/** A dotted line while the call is quiet; a stroke in the bot's colour whose length follows the voice. */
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
      <span className="call-wave-stroke" />
    </span>
  );
}
