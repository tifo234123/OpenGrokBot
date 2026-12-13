import type { ReactNode } from "react";
import { Loader2, Square } from "lucide-react";

import { t } from "@/lib/i18n";
import type { CallLine } from "@/lib/call-transcript";
import type { MausColor } from "@/lib/mascot";
import { CallCard } from "./call/CallCard";
import type { CallIdleBeat } from "./call/CallScreen";
import { CallNote } from "./CallNote";
import type { KeyId } from "./keys/key-catalog";

export type TurnsPhase = "listening" | "sending" | "working" | "speaking";

/** A Take turns call as a bar under the chat's header: who, how loud, and its controls; its full screen shows the last
 * line said. The chat keeps the whole conversation. */
export function TurnsCallBar({
  callId, label, keysHint, avatar, screenAvatar, name, tint, phase, status, startedAt, lines = [], live, hint, level, muted, reading, note,
  noteFix, error, settings, onMute, onEnd, onStopReading, onRetry,
}: {
  callId: string;
  label: string;
  keysHint: string;
  avatar: ReactNode;
  screenAvatar?: (idle: CallIdleBeat | null) => ReactNode;
  name: string;
  tint?: MausColor;
  phase: TurnsPhase;
  status: string;
  startedAt?: number;
  lines?: readonly CallLine[];
  /** The person's words while they talk. */
  live: string;
  /** Quiet words in their place: a prompt, or what is being read aloud. */
  hint: string;
  level: number;
  muted: boolean;
  reading: boolean;
  note: string | null;
  noteFix: KeyId | null;
  error: string | undefined;
  settings?: (closeSettings: () => void, hideScreen: () => void) => ReactNode;
  onMute: () => void;
  onEnd: () => void;
  onStopReading: () => void;
  onRetry: () => void;
}) {
  const muteLabel = muted ? t("call.live.unmute") : t("call.live.mute");
  return (
    <CallCard
      label={label}
      keysHint={keysHint}
      tint={tint}
      botName={name}
      avatar={avatar}
      screenAvatar={screenAvatar}
      startedAt={startedAt}
      settings={settings}
      dataset={{ "data-turns-call-bar": phase }}
      status={(
        <span className="flex items-center gap-1">
          {(phase === "working" || phase === "sending") && <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {status}
        </span>
      )}
      level={phase === "listening" && !muted ? level : null}
      speaking={phase === "speaking"}
      muted={muted}
      lines={lines}
      live={live}
      hint={hint}
      mute={{ label: muteLabel, onClick: onMute }}
      hangUp={{ label: t("call.live.hangUp"), chord: { text: "Esc", aria: "Escape" }, onClick: onEnd }}
      leading={reading && (
        <button
          type="button"
          data-call-stop-reading
          aria-label={t("call.turns.stopReading")}
          aria-keyshortcuts="Space"
          title={`${t("call.turns.stopReading")} (Space)`}
          className="call-round"
          onClick={onStopReading}
        >
          <Square className="size-3.5" aria-hidden="true" />
        </button>
      )}
    >
      {note && <CallNote callId={callId} note={note} fix={noteFix} onRetry={onRetry} className="mt-2 w-full" />}
      {error && <p className="mt-2 min-w-0 break-words text-[12px] text-danger">{error}</p>}
    </CallCard>
  );
}
