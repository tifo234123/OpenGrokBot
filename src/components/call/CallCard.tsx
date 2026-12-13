import { forwardRef, useState, type CSSProperties, type ReactNode } from "react";
import { MessageSquareText, Mic, MicOff, PhoneOff, Settings } from "lucide-react";

import { t } from "@/lib/i18n";
import type { MausColor } from "@/lib/mascot";
import type { CallLine } from "@/lib/call-transcript";
import { CallTranscript } from "./CallTranscript";
import { CallWaveform } from "./CallWaveform";

export interface CallCardControl {
  label: string;
  /** The keyboard chord, shown in the tooltip and given to assistive tech. */
  chord?: { text: string; aria: string };
}

export interface CallCardProps {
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

const title = (control: CallCardControl) => (control.chord ? `${control.label} (${control.chord.text})` : control.label);

/** A call as a compact card over the composer: the bot's mascot, the voice as a waveform, the call's round buttons and
 * the last few lines said, all in the bot's colour. */
export const CallCard = forwardRef<HTMLDivElement, CallCardProps>(function CallCard({
  label, keysHint, tint, botName, avatar, status, level, speaking, muted, ending = false, lines, live = "", hint = "",
  mute, hangUp, settings, leading, children, dataset,
}, ref) {
  const [showLines, setShowLines] = useState(true);
  const style = tint ? ({ "--call-tint": `var(--identity-${tint})` } as CSSProperties) : undefined;
  return (
    <div
      ref={ref}
      role="region"
      data-call-card=""
      aria-label={label}
      title={keysHint}
      {...dataset}
      className="pointer-events-auto popover-surface call-card relative mx-auto mb-2 w-[calc(100%-2.5rem)] max-w-[30rem] rounded-xl px-3 py-2.5 text-[13px] text-ink animate-pop-in motion-reduce:animate-none"
      style={style}
    >
      <div className="flex items-center gap-2.5">
        <span className="shrink-0">{avatar}</span>
        <CallWaveform level={level} speaking={speaking} muted={muted && !speaking} />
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
              className="call-round"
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
            className="call-round"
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
            className="call-round"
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
            className="call-round"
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
