import { forwardRef, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Mic, MicOff, PhoneOff, Settings } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { MausColor } from "@/lib/mascot";
import type { CallLine } from "@/lib/call-transcript";
import { reducedMotion } from "../MenuMotion";
import { ELEVATED_FLOAT } from "../elevated";
import { Layer } from "../Layer";
import { CallScreen, type CallIdleBeat } from "./CallScreen";
import { CallWaveform, callWaveMode } from "./CallWaveform";

export interface CallCardControl {
  label: string;
  /** The keyboard chord, shown in the tooltip and given to assistive tech. */
  chord?: { text: string; aria: string };
}

export interface CallSettingsControls {
  /** Closes the settings and returns to the call screen's gear. */
  close: () => void;
  /** Takes the call screen away at once, then runs `then`: for a setting that opens elsewhere in the app. */
  leave: (then: () => void) => void;
}

export interface CallCardProps {
  label: string;
  /** The tooltip over the whole bar: the call's keys. */
  keysHint?: string;
  /** The bot's colour; a room's call has none and takes the accent. */
  tint?: MausColor;
  botName: string;
  avatar: ReactNode;
  /** The mascot on the full call screen; `idle` is set while the call is silent, for a mascot at rest that blinks now and
   * then. The bar's own avatar when absent. */
  screenAvatar?: (idle: CallIdleBeat | null) => ReactNode;
  /** What the call is doing, read out when it changes. Never a running clock. */
  announce: string;
  /** A state worth showing under the bar: connecting, working, muted. Empty while the call simply listens or speaks. */
  state?: string;
  /** Epoch ms the call began, for the full screen's clock; null while it connects. */
  startedAt?: number | null;
  level: number | null;
  speaking: boolean;
  muted: boolean;
  ending?: boolean;
  lines: readonly CallLine[];
  live?: string;
  hint?: string;
  mute: CallCardControl & { onClick: () => void };
  /** `silence` is for a hang-up that removes the bar: it stops the microphone and the voice at once, and `onClick` follows
   * when the bar has left. Without it `onClick` runs at once and the bar stays until its owner takes it away. */
  hangUp: CallCardControl & { onClick: () => void; silence?: () => void };
  /** The in-call settings, shown on the full screen under the clock. */
  settings?: (controls: CallSettingsControls) => ReactNode;
  /** Buttons before the standard ones, such as Stop reading. */
  leading?: ReactNode;
  /** Lines under the bar: notes and errors. */
  children?: ReactNode;
  dataset?: Record<`data-${string}`, string | undefined>;
}

const title = (control: CallCardControl) => (control.chord ? `${control.label} (${control.chord.text})` : control.label);
const PULL_OPENS_PX = 32;

/** The bot's colour on a surface outside the chat, which sets `--bot-accent` only within itself. */
function callAccentStyle(tint: MausColor | undefined): CSSProperties | undefined {
  return tint ? ({ "--call-tint": `var(--identity-${tint})`, "--bot-accent": `var(--identity-${tint})` } as CSSProperties) : undefined;
}

const SHADE_OUT_MS = 450;
const BAR_OUT_MS = 300;

type Screen = "closed" | "open" | "closing";

/** A call as a glass bar under the chat's header: the bot's mascot, its voice as a line, and the call's round buttons.
 * Pulling its grabber down, clicking it or pressing the down arrow on it drops the full call screen over the chat. */
export const CallCard = forwardRef<HTMLDivElement, CallCardProps>(function CallCard({
  label, keysHint, tint, botName, avatar, screenAvatar, announce, state = "", startedAt, level, speaking, muted, ending = false, lines,
  live = "", hint = "", mute, hangUp, settings, leading, children, dataset,
}, ref) {
  const style = tint ? ({ "--call-tint": `var(--identity-${tint})` } as CSSProperties) : undefined;
  const grabberRef = useRef<HTMLButtonElement>(null);
  const gearRef = useRef<HTMLButtonElement>(null);
  const screenId = useId();
  const [screen, setScreen] = useState<Screen>("closed");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);
  const later = (ms: number, run: () => void) => {
    if (reducedMotion()) return run();
    timers.current.push(window.setTimeout(run, ms));
  };

  const afterScreen = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (screen !== "closed") return;
    const then = afterScreen.current;
    afterScreen.current = null;
    then?.();
  }, [screen]);

  const openScreen = (withSettings = false) => {
    setSettingsOpen(withSettings && Boolean(settings));
    setScreen("open");
  };
  const hideScreen = () => {
    setScreen("closing");
    later(SHADE_OUT_MS, () => {
      setScreen("closed");
      setSettingsOpen(false);
      grabberRef.current?.focus();
    });
  };
  const leaveScreen = (then: () => void) => {
    afterScreen.current = then;
    clearTimers();
    setScreen("closed");
    setSettingsOpen(false);
  };
  const closeSettings = () => {
    setSettingsOpen(false);
    gearRef.current?.focus();
  };
  const endCall = () => {
    if (ending || leaving) return;
    if (!hangUp.silence || screen !== "closed") return hangUp.onClick();
    hangUp.silence();
    setLeaving(true);
    later(BAR_OUT_MS, hangUp.onClick);
  };

  const pull = useRef<{ id: number; y: number } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    pull.current = { id: event.pointerId, y: event.clientY };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser no longer tracks cannot be captured; the pull still reads its moves over the grabber.
    }
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = pull.current;
    if (!start || start.id !== event.pointerId || event.clientY - start.y < PULL_OPENS_PX) return;
    pull.current = null;
    openScreen();
  };
  const endPull = () => { pull.current = null; };

  const shownState = leaving ? t("call.live.hangingUp") : state;
  const said = leaving ? t("call.live.hangingUp") : announce;
  const caption = live || [...lines].reverse().find((line) => line.who === "bot")?.text || "";
  const words = leaving ? "" : live;
  const muteButton = (
    <button
      type="button"
      data-mute
      aria-pressed={muted}
      aria-label={mute.label}
      aria-keyshortcuts={mute.chord?.aria}
      title={title(mute)}
      className="call-round"
      onClick={mute.onClick}
    >
      {muted ? <MicOff className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
    </button>
  );

  return (
    <div
      ref={ref}
      role="region"
      data-call-card=""
      data-call-leaving={leaving || undefined}
      aria-label={label}
      title={keysHint}
      {...dataset}
      className="pointer-events-auto call-bar relative mx-auto mt-2 mb-2 w-[calc(100%-2.5rem)] max-w-[30rem] text-[13px] text-ink"
      style={style}
    >
      <div data-call-capsule className={cn("call-capsule relative flex items-center gap-3 rounded-full py-3.5 ps-4 pe-3.5", ELEVATED_FLOAT)}>
        <span className="shrink-0">{avatar}</span>
        <CallWaveform level={level} speaking={speaking} muted={muted && !speaking} />
        <span className="flex shrink-0 items-center gap-2">
          {leading}
          {settings && (
            <button
              type="button"
              aria-label={t("call.live.settings")}
              aria-haspopup="dialog"
              aria-expanded={screen !== "closed" && settingsOpen}
              aria-controls={screen === "closed" ? undefined : screenId}
              title={t("call.live.settings")}
              className="call-round"
              onClick={() => openScreen(true)}
            >
              <Settings className="size-4" aria-hidden="true" />
            </button>
          )}
          {muteButton}
          <button
            type="button"
            data-end
            disabled={ending || leaving}
            aria-label={hangUp.label}
            aria-keyshortcuts={hangUp.chord?.aria}
            title={title(hangUp)}
            className="call-round"
            onClick={endCall}
          >
            <PhoneOff className="size-4" aria-hidden="true" />
          </button>
        </span>
        <button
          ref={grabberRef}
          type="button"
          data-call-grabber
          aria-label={t("call.screen.open")}
          title={t("call.screen.open")}
          aria-haspopup="dialog"
          aria-expanded={screen === "open"}
          aria-controls={screen === "closed" ? undefined : screenId}
          className="call-grabber touch-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPull}
          onPointerCancel={endPull}
          onClick={() => openScreen()}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown") return;
            event.preventDefault();
            openScreen();
          }}
        />
      </div>
      {screen === "closed" && <p role="status" data-call-announce className="sr-only">{said}</p>}
      <p
        dir="auto"
        data-call-words={words ? "heard" : shownState ? "state" : "hint"}
        aria-hidden={!words && Boolean(shownState) ? true : undefined}
        className={cn("mt-1.5 h-4 truncate px-4 text-center text-[12px] leading-4", words ? "text-ink-secondary" : "text-ink-tertiary")}
      >
        {words || shownState || hint}
      </p>
      {children}
      {screen !== "closed" && (
        <Layer modal>
        <CallScreen
          id={screenId}
          label={label}
          style={callAccentStyle(tint)}
          botName={botName}
          avatar={screenAvatar ?? (() => avatar)}
          quiet={!speaking && callWaveMode(level, speaking) === "quiet"}
          announce={said}
          state={shownState}
          startedAt={startedAt}
          caption={caption}
          muted={muted}
          ending={ending || leaving}
          closing={screen === "closing"}
          settingsOpen={settingsOpen}
          settings={settings?.({ close: closeSettings, leave: leaveScreen })}
          gearRef={gearRef}
          mute={mute}
          hangUp={hangUp}
          onHide={hideScreen}
          onCloseSettings={closeSettings}
          onToggleSettings={settings ? () => setSettingsOpen((open) => !open) : undefined}
        />
        </Layer>
      )}
    </div>
  );
});
