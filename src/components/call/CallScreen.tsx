import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronUp, Mic, MicOff, PhoneOff, Settings } from "lucide-react";

import { formatCallDuration } from "../../../shared/live-call";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { t } from "@/lib/i18n";
import type { MausMotion } from "@/lib/mascot";
import { reducedMotion } from "../MenuMotion";
import type { CallCardControl } from "./CallCard";

export interface CallIdleBeat {
  motion?: MausMotion;
  motionKey: number;
}

const BLINK_EVERY_MS = 2_000;
const BLINK_SPREAD_MS = 2_000;

/** A blink every two to four seconds while `active`; none with reduced motion. */
function useIdleBeat(active: boolean): CallIdleBeat | null {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!active || reducedMotion()) return;
    let timer = 0;
    const next = () => {
      timer = window.setTimeout(() => {
        setBeat((count) => count + 1);
        next();
      }, BLINK_EVERY_MS + Math.random() * BLINK_SPREAD_MS);
    };
    next();
    return () => clearTimeout(timer);
  }, [active]);
  if (!active) return null;
  return beat ? { motion: "blink", motionKey: beat } : { motionKey: 0 };
}

const title = (control: CallCardControl) => (control.chord ? `${control.label} (${control.chord.text})` : control.label);

export function useCallClock(startedAt: number | null | undefined): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt == null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [startedAt]);
  return startedAt == null ? null : formatCallDuration(Math.max(0, Math.floor((now - startedAt) / 1000)));
}

/** The call over the whole chat: who, how long, the last thing the bot said, and the call's three round buttons. */
export function CallScreen({
  id, label, style, botName, avatar, quiet, status, startedAt, caption, muted, ending, closing, settingsOpen, settings, mute, hangUp,
  children, onHide, onToggleSettings,
}: {
  id: string;
  label: string;
  style?: CSSProperties;
  botName: string;
  avatar: (idle: CallIdleBeat | null) => ReactNode;
  quiet: boolean;
  status: ReactNode;
  startedAt?: number | null;
  caption: string;
  muted: boolean;
  ending: boolean;
  closing: boolean;
  settingsOpen: boolean;
  settings?: ReactNode;
  mute: CallCardControl & { onClick: () => void };
  hangUp: CallCardControl & { onClick: () => void };
  children?: ReactNode;
  onHide: () => void;
  onToggleSettings?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useModalDialog(ref, onHide);
  const clock = useCallClock(startedAt);
  const idle = useIdleBeat(quiet && !closing);
  const settingsId = useId();
  return (
    <div
      ref={ref}
      id={id}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      data-call-screen={closing ? "closing" : "open"}
      className="call-screen fixed inset-0 z-[60] flex flex-col bg-app text-ink outline-none"
      style={style}
    >
      <div className="flex shrink-0 p-4">
        <button type="button" data-call-hide aria-label={t("call.screen.hide")} title={t("call.screen.hide")} className="call-round" onClick={onHide}>
          <ChevronUp className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="-mt-6 flex shrink-0 flex-col items-center px-6 text-center">
        <span data-call-screen-mascot={idle ? "idle" : "active"}>{avatar(idle)}</span>
        <h2 className="mt-4 max-w-full truncate text-[20px] font-semibold tracking-[-0.01em]">{botName}</h2>
        {clock !== null && <p data-call-clock className="mt-1 text-[15px] tabular-nums text-ink-tertiary">{clock}</p>}
        <p role="status" className="sr-only">{status}</p>
      </div>
      {settingsOpen && settings && (
        <div id={settingsId} data-call-settings className="mx-auto mt-6 flex w-full max-w-[30rem] justify-center px-4">{settings}</div>
      )}
      <div className="min-h-4 flex-1" />
      <div className="mx-auto w-full max-w-[40rem] px-8">
        {!settingsOpen && caption && (
          <p dir="auto" data-call-caption className="mb-6 line-clamp-3 text-[17px] leading-6 text-ink">{caption}</p>
        )}
        {children}
      </div>
      <div className="mx-auto flex w-full max-w-[40rem] shrink-0 items-center gap-3 px-8 pb-8 pt-2">
        <button
          type="button"
          data-mute
          data-size="lg"
          aria-pressed={muted}
          aria-label={mute.label}
          aria-keyshortcuts={mute.chord?.aria}
          title={title(mute)}
          className="call-round"
          onClick={mute.onClick}
        >
          {muted ? <MicOff className="size-5" aria-hidden="true" /> : <Mic className="size-5" aria-hidden="true" />}
        </button>
        {settings && onToggleSettings && (
          <button
            type="button"
            data-size="lg"
            data-call-gear
            aria-label={t("call.live.settings")}
            aria-expanded={settingsOpen}
            aria-controls={settingsOpen ? settingsId : undefined}
            title={t("call.live.settings")}
            className="call-round"
            onClick={onToggleSettings}
          >
            <Settings className="size-5" aria-hidden="true" />
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          data-end
          data-size="lg"
          disabled={ending}
          aria-label={hangUp.label}
          aria-keyshortcuts={hangUp.chord?.aria}
          title={title(hangUp)}
          className="call-round"
          onClick={hangUp.onClick}
        >
          <PhoneOff className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
