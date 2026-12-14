import type { ReactNode } from "react";
import { Loader2, Square } from "lucide-react";

import { t } from "@/lib/i18n";
import type { CallLine } from "@/lib/call-transcript";
import type { AccentBot } from "@/lib/bot-accent";
import type { MausColor } from "@/lib/mascot";
import { AdvancedCallCard } from "./call/AdvancedCallCard";
import { CallCard, type CallSettingsControls } from "./call/CallCard";
import type { CallIdleBeat } from "./call/CallScreen";
import { CallNote } from "./CallNote";
import type { KeyId } from "./keys/key-catalog";

export type TurnsPhase = "listening" | "sending" | "working" | "speaking";

/** A Take turns call: in Simple mode a bar under the chat's header whose full screen shows the last line said, in
 * Advanced mode a card over the composer with the last lines said. The chat keeps the whole conversation. */
export function TurnsCallBar({
  advanced, callId, label, keysHint, avatar, screenAvatar, name, tint, accent, phase, status, startedAt, lines = [], live, hint, holdHint = "", level,
  muted, reading, note, noteFix, error, settings, onMute, onEnd, onSilence, onStopReading, onRetry,
}: {
  advanced: boolean;
  callId: string;
  label: string;
  keysHint: string;
  avatar: ReactNode;
  screenAvatar?: (idle: CallIdleBeat | null) => ReactNode;
  name: string;
  tint?: MausColor;
  accent?: AccentBot;
  phase: TurnsPhase;
  status: string;
  startedAt?: number;
  lines?: readonly CallLine[];
  /** The person's words while they talk. */
  live: string;
  /** Quiet words in their place: a prompt, or what is being read aloud. */
  hint: string;
  /** The prompt for a call that can also be talked to by holding keys; replaces `hint` on the bar. */
  holdHint?: string;
  level: number;
  muted: boolean;
  reading: boolean;
  note: string | null;
  noteFix: KeyId | null;
  error: string | undefined;
  settings?: (controls: CallSettingsControls) => ReactNode;
  onMute: () => void;
  onEnd: () => void;
  /** Stops the microphone and the voice before the bar has left. */
  onSilence?: () => void;
  onStopReading: () => void;
  onRetry: () => void;
}) {
  const muteLabel = muted ? t("call.live.unmute") : t("call.live.mute");
  const waiting = phase === "working" || phase === "sending";
  const shared = {
    label,
    keysHint,
    tint,
    botName: name,
    avatar,
    dataset: { "data-turns-call-bar": phase } as const,
    level: phase === "listening" && !muted ? level : null,
    speaking: phase === "speaking",
    muted,
    lines,
    live,
    mute: { label: muteLabel, onClick: onMute },
    leading: reading && (
      <button
        type="button"
        data-call-stop-reading
        aria-label={t("call.turns.stopReading")}
        aria-keyshortcuts="Space"
        title={`${t("call.turns.stopReading")} (Space)`}
        className={advanced ? "call-chip" : "call-round"}
        onClick={onStopReading}
      >
        <Square className="size-3.5" aria-hidden="true" />
      </button>
    ),
  };
  const notes = (
    <>
      {note && <CallNote callId={callId} note={note} fix={noteFix} onRetry={onRetry} className="mt-2 w-full" />}
      {error && <p className="mt-2 min-w-0 break-words text-[12px] text-danger">{error}</p>}
    </>
  );
  const hangUp = { label: t("call.live.hangUp"), chord: { text: "Esc", aria: "Escape" }, onClick: onEnd };
  if (advanced) {
    return (
      <AdvancedCallCard
        {...shared}
        hint={hint}
        hangUp={hangUp}
        status={(
          <span className="flex items-center gap-1">
            {waiting && <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {status}
          </span>
        )}
      >
        {notes}
      </AdvancedCallCard>
    );
  }
  return (
    <CallCard
      {...shared}
      accent={accent}
      screenAvatar={screenAvatar}
      startedAt={startedAt}
      settings={settings}
      announce={status}
      state={waiting ? status : muted ? t("call.turns.muted") : ""}
      hint={holdHint || hint}
      hangUp={{ ...hangUp, silence: onSilence }}
    >
      {notes}
    </CallCard>
  );
}
