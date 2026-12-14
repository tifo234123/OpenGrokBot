import { forwardRef, useState, type CSSProperties, type ReactNode } from "react";
import { MessageSquareText, Mic, MicOff, PhoneOff, Settings } from "lucide-react";

import { t } from "@/lib/i18n";
import type { MausColor } from "@/lib/mascot";
import type { CallLine } from "@/lib/call-transcript";
import type { CallCardControl } from "./CallCard";
import { CallTranscript } from "./CallTranscript";
import { callWaveMode } from "./CallWaveform";

export interface AdvancedCallCardProps {
  label: string;
  /** The tooltip over the whole card: the call's keys. */
  keysHint?: string;
  /** The bot's colour; a room's call has none and takes the accent. */
  tint?: MausColor;
  botName: string;
  avatar: ReactNode;
  status: ReactNode;
  level: number | null;
  speaking: boolean;
  muted: boolean;
  ending?: boolean;
  lines: readonly CallLine[];
  live?: string;
  hint?: string;
  mute: CallCardControl & { onClick: () => void };
  hangUp: CallCardControl & { onClick: () => void };
  settings?: { open: boolean; onClick: () => void; ref?: React.Ref<HTMLButtonElement> };
  /** Buttons before the standard ones, such as Stop reading. */
  leading?: ReactNode;
  /** Lines under the transcript: notes, errors, a settings sheet. */
  children?: ReactNode;
  dataset?: Record<`data-${string}`, string | undefined>;
}

/** Each slot's height at full volume: tallest in the middle, uneven so it reads as a voice. */
const WEIGHTS = [0.2, 0.3, 0.45, 0.35, 0.6, 0.5, 0.8, 0.65, 1, 0.75, 0.9, 0.55, 0.7, 0.4, 0.5, 0.3, 0.2];

/** A row of dots that rise into bars with the voice on the call. */
function CallBars({ level, speaking, muted = false }: { level: number | null; speaking: boolean; muted?: boolean }) {
  const mode = muted ? "quiet" : callWaveMode(level, speaking);
  return (
    <span
      aria-hidden="true"
      data-wave={mode}
      data-call-level={(mode === "level" ? level ?? 0 : 0).toFixed(2)}
      data-muted={muted || undefined}
      className="call-bars min-w-[5.5rem] flex-1"
      style={{ "--call-wave-level": mode === "level" ? Math.sqrt(Math.min(1, level ?? 0)).toFixed(2) : "0" } as CSSProperties}
    >
      {WEIGHTS.map((weight, index) => (
        <span key={index} style={{ "--call-wave-weight": weight, "--call-wave-index": index } as CSSProperties} />
      ))}
    </span>
  );
}

const title = (control: CallCardControl) => (control.chord ? `${control.label} (${control.chord.text})` : control.label);

/** Advanced mode's call: a compact card over the composer with the bot's mascot, the voice as a waveform, the call's
 * round buttons and the last few lines said, all in the bot's colour. */
export const AdvancedCallCard = forwardRef<HTMLDivElement, AdvancedCallCardProps>(function AdvancedCallCard({
  label, keysHint, tint, botName, avatar, status, level, speaking, muted, ending = false, lines, live = "", hint = "",
  mute, hangUp, settings, leading, children, dataset,
}, ref) {
  const [showLines, setShowLines] = useState(true);
  const style = tint ? ({ "--call-tint": `var(--identity-${tint})` } as CSSProperties) : undefined;
  return (
    <div
      ref={ref}
      role="region"
      data-call-card="advanced"
      aria-label={label}
      title={keysHint}
      {...dataset}
      className="pointer-events-auto popover-surface call-card relative mx-auto mb-2 w-[calc(100%-2.5rem)] max-w-[30rem] rounded-xl px-3 py-2.5 text-[13px] text-ink animate-pop-in motion-reduce:animate-none"
      style={style}
    >
      <div className="flex items-center gap-2.5">
        <span className="shrink-0">{avatar}</span>
        <CallBars level={level} speaking={speaking} muted={muted && !speaking} />
        <span className="flex shrink-0 items-center gap-1.5">
          {leading}
          {settings && (
            <button
              ref={settings.ref}
              type="button"
              aria-label={t("call.live.settings")}
              aria-expanded={settings.open}
              aria-haspopup="dialog"
              title={t("call.live.settings")}
              className="call-chip"
              onClick={settings.onClick}
            >
              <Settings className="size-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            aria-label={t("call.card.transcript")}
            aria-pressed={showLines}
            title={t("call.card.transcript")}
            className="call-chip"
            onClick={() => setShowLines((shown) => !shown)}
          >
            <MessageSquareText className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={muted}
            aria-label={mute.label}
            aria-keyshortcuts={mute.chord?.aria}
            title={title(mute)}
            className="call-chip"
            onClick={mute.onClick}
          >
            {muted ? <MicOff className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            data-end
            disabled={ending}
            aria-label={hangUp.label}
            aria-keyshortcuts={hangUp.chord?.aria}
            title={title(hangUp)}
            className="call-chip"
            onClick={hangUp.onClick}
          >
            <PhoneOff className="size-4" aria-hidden="true" />
          </button>
        </span>
      </div>
      <p role="status" className="mt-1.5 truncate text-[12px] leading-4 tabular-nums text-ink-tertiary">{status}</p>
      <CallTranscript lines={lines} live={live} hint={hint} botName={botName} tint={tint} showLines={showLines} />
      {children}
    </div>
  );
});
