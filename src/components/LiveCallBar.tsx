import { useEffect, useRef, useState } from "react";
import { ExternalLink, PhoneOff, RotateCcw, X } from "lucide-react";

import { t } from "@/lib/i18n";
import { isMacPlatform } from "@/lib/keyboard-shortcuts";
import { holdLiveCallWakeLock } from "@/lib/live-call-wake-lock";
import {
  dismissLiveNotice, hangUpLiveCall, isLiveCallRunning, liveAudioSources, liveCallChord, setLiveMuted, takeLiveCallAction, useLiveMedia,
  type LiveCallAction, type LiveMediaState,
} from "@/lib/live-call-media";
import { useAudioLevel } from "@/lib/call-audio-level";
import { EMPTY_LIVE_TRANSCRIPT, foldLiveTranscript, type LiveTranscript } from "@/lib/call-transcript";
import { api, liveCallFromFrame, nextLiveCallLookup, type Action, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useAdvancedMode } from "@/lib/interface-mode";
import { cn } from "@/lib/cn";
import type { LiveCallState, LiveClient } from "../../shared/wire";
import { BotAvatar } from "./Avatar";
import { AdvancedCallCard } from "./call/AdvancedCallCard";
import { CallCard } from "./call/CallCard";
import { LiveCallSettings } from "./LiveCallSettings";
import { OpenSystemSettings } from "./OpenSystemSettings";

export type LiveCallBarView =
  | { kind: "local"; title: string; caption: string; heard: string; muted: boolean; ending: boolean; hint: string | null }
  | { kind: "remote"; title: string; callId: string }
  | { kind: "notice"; text: string; action: LiveCallAction | null; micSettings?: boolean };

const DEVICE_KEY = {
  ios: "call.live.device.ios",
  android: "call.live.device.android",
  desktop: "call.live.device.desktop",
  web: "call.live.device.web",
} as const satisfies Record<LiveClient, string>;

function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function liveCallBarView({ bot, media, server, now }: {
  bot: { id: string; threadId: string; name: string };
  media: LiveMediaState;
  server: LiveCallState | null;
  now: number;
}): LiveCallBarView | null {
  const here = media.botId === bot.id && media.threadId === bot.threadId;
  if (here && (media.phase === "failed" || media.phase === "ended") && media.notice) {
    return { kind: "notice", text: media.notice, action: media.phase === "failed" ? media.action : null, ...(media.micSettings ? { micSettings: true } : {}) };
  }
  if (here && isLiveCallRunning(media.phase)) {
    const when = media.startedAt !== null ? clock(now - media.startedAt) : t("call.live.connecting");
    return {
      kind: "local",
      title: media.hangingUp ? t("call.live.hangingUp") : `${t("call.live.with", { name: bot.name })} · ${when}`,
      caption: media.caption,
      heard: media.heard,
      muted: media.muted,
      ending: media.phase === "ending",
      hint: media.notice,
    };
  }
  if (
    server && server.status !== "ending" && server.status !== "ended"
    && server.botId === bot.id && server.threadId === bot.threadId && server.callId !== media.callId
  ) {
    return { kind: "remote", title: t("call.live.onPhone", { name: bot.name, device: t(DEVICE_KEY[server.client]) }), callId: server.callId };
  }
  return null;
}

export function liveLineHeldElsewhere(media: LiveMediaState, server: LiveCallState | null): boolean {
  return Boolean(server && server.status !== "ended") && !isLiveCallRunning(media.phase);
}

export async function hangUpRemoteCall(
  callId: string,
  since: number,
  dispatch: (action: Action) => void,
  request: typeof api = api,
): Promise<void> {
  try {
    await request("/api/live/call/end", { method: "POST", body: JSON.stringify({ callId }) });
  } catch {
    try {
      const seq = nextLiveCallLookup();
      const answer = liveCallFromFrame(await request<unknown>("/api/live/call"));
      if (answer) dispatch({ type: "liveCallLookup", call: answer.call, since, seq });
    } catch {
    }
  }
}

const VOICE_FROM = 0.06;
const ANSWERING_MS = 1_200;
const liveSources = () => {
  const sources = liveAudioSources();
  return [sources.microphone, sources.remote];
};

/** The call's lines so far, folded from what it hears and says; a new call starts a new transcript. */
function useLiveTranscript(media: Pick<LiveMediaState, "callId" | "heard" | "caption"> | null): LiveTranscript {
  const [state, setState] = useState({ callId: null as string | null, transcript: EMPTY_LIVE_TRANSCRIPT });
  const callId = media?.callId ?? null;
  const heard = media?.heard ?? "";
  const caption = media?.caption ?? "";
  useEffect(() => {
    setState((current) => {
      const base = current.callId === callId ? current.transcript : EMPTY_LIVE_TRANSCRIPT;
      const transcript = foldLiveTranscript(base, { heard, caption });
      return transcript === current.transcript && current.callId === callId ? current : { callId, transcript };
    });
  }, [callId, heard, caption]);
  return state.callId === callId ? state.transcript : EMPTY_LIVE_TRANSCRIPT;
}

/** Whether `value` changed within the last `ms`: the voice is speaking while its caption grows. */
function useRecentChange(value: string, ms: number): boolean {
  const [recent, setRecent] = useState(false);
  useEffect(() => {
    if (!value) return setRecent(false);
    setRecent(true);
    const settle = setTimeout(() => setRecent(false), ms);
    return () => clearTimeout(settle);
  }, [value, ms]);
  return recent;
}

export function LiveCallBar({ bot }: { bot: Bot }) {
  const liveCall = useStoreSelector((state) => state.liveCall);
  const liveCallVersion = useStoreSelector((state) => state.liveCallVersion);
  const dispatch = useStoreDispatch();
  const media = useLiveMedia();
  const advanced = useAdvancedMode();
  const [now, setNow] = useState(() => Date.now());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const gearRef = useRef<HTMLButtonElement>(null);
  const view = liveCallBarView({ bot, media, server: liveCall, now });
  const kind = view?.kind;
  const transcript = useLiveTranscript(kind === "local" ? media : null);
  const level = useAudioLevel(liveSources, kind === "local");
  const answering = useRecentChange(kind === "local" ? media.caption : "", ANSWERING_MS);

  useEffect(() => {
    if (kind !== "local") return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [kind]);

  useEffect(() => {
    if (kind !== "local") setSettingsOpen(false);
  }, [kind]);

  // Keep the screen on while the call is live: locking the phone suspends the page
  // and drops the WebRTC connection.
  useEffect(() => {
    if (kind !== "local") return undefined;
    return holdLiveCallWakeLock();
  }, [kind]);

  useEffect(() => {
    if (!settingsOpen) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setSettingsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [settingsOpen]);

  if (!view) return null;
  const button = "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium transition-colors";
  const frame = "pointer-events-auto mx-5 mb-2 flex items-center rounded-xl border bg-panel px-3 py-2 text-[13px] text-ink";

  if (view.kind === "notice") {
    const action = view.action === "open-in-browser"
      ? { label: t("call.live.openInBrowser"), Icon: ExternalLink }
      : view.action === "retry" ? { label: t("call.live.tryAgain"), Icon: RotateCcw } : null;
    return (
      <div role="status" className={cn(frame, "gap-2 border-hairline/60")}>
        <span className="min-w-0 flex-1 truncate" title={view.text}>{view.text}</span>
        {view.micSettings && <OpenSystemSettings pane="mic" />}
        {action && (
          <button type="button" aria-label={action.label} className={cn(button, "bg-raised hover:bg-raised-hover")} onClick={takeLiveCallAction}>
            <action.Icon className="size-3.5" /> <span className="hidden sm:inline">{action.label}</span>
          </button>
        )}
        <button type="button" aria-label={t("call.live.close")} className={cn(button, "text-ink-secondary hover:text-ink")} onClick={dismissLiveNotice}>
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  if (view.kind === "remote") {
    const callId = view.callId;
    return (
      <div role="status" className={cn(frame, "gap-2 border-success/40")}>
        <span className="size-2 shrink-0 rounded-full bg-success" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{view.title}</span>
        <button
          type="button"
          aria-label={t("call.live.hangUp")}
          className={cn(button, "bg-danger text-white hover:brightness-110")}
          onClick={() => void hangUpRemoteCall(callId, liveCallVersion, dispatch)}
        >
          <PhoneOff className="size-3.5" /> <span className="hidden sm:inline">{t("call.live.hangUp")}</span>
        </button>
      </div>
    );
  }

  const isMac = isMacPlatform();
  const muteLabel = view.muted ? t("call.live.unmute") : t("call.live.mute");
  const quietVoice = level < VOICE_FROM && answering;
  const mascotState = bot.busy ? "working" : answering ? "sending" : "listening";
  const mute = { label: muteLabel, chord: liveCallChord("mute", isMac), onClick: () => setLiveMuted(!view.muted) };
  const hangUp = { label: t("call.live.hangUp"), chord: liveCallChord("hangUp", isMac), onClick: () => void hangUpLiveCall() };
  if (advanced) {
    return (
      <AdvancedCallCard
        ref={rootRef}
        label={t("call.live.with", { name: bot.name })}
        tint={bot.color}
        botName={bot.name}
        avatar={<BotAvatar bot={bot} state={mascotState} size={28} />}
        status={view.title}
        level={quietVoice ? null : level}
        speaking={answering}
        muted={view.muted}
        ending={view.ending}
        lines={transcript.lines}
        mute={mute}
        hangUp={hangUp}
        settings={{ open: settingsOpen, ref: gearRef, onClick: () => setSettingsOpen((open) => !open) }}
      >
        {view.hint && <p role="status" className="mt-2 truncate text-[12px] text-warning" title={view.hint}>{view.hint}</p>}
        {settingsOpen && (
          <div className="absolute bottom-full right-0 z-40 mb-2">
            <LiveCallSettings
              bot={bot}
              onClose={() => {
                setSettingsOpen(false);
                gearRef.current?.focus();
              }}
            />
          </div>
        )}
      </AdvancedCallCard>
    );
  }
  const state = media.hangingUp
    ? t("call.live.hangingUp")
    : media.startedAt === null ? t("call.live.connecting") : view.muted ? t("call.turns.muted") : bot.busy ? t("chat.activity.working") : "";
  return (
    <CallCard
      label={t("call.live.with", { name: bot.name })}
      tint={bot.color}
      accent={bot}
      botName={bot.name}
      avatar={<BotAvatar bot={bot} state={mascotState} size={36} />}
      screenAvatar={(idle) => idle ? <BotAvatar bot={bot} size={64} motion={idle.motion} motionKey={idle.motionKey} /> : <BotAvatar bot={bot} state={mascotState} size={64} />}
      announce={state || t("call.live.with", { name: bot.name })}
      state={state}
      startedAt={media.startedAt}
      level={quietVoice ? null : level}
      speaking={answering}
      muted={view.muted}
      ending={view.ending}
      lines={transcript.lines}
      mute={mute}
      hangUp={hangUp}
      settings={({ close }) => <LiveCallSettings bot={bot} onClose={close} />}
    >
      {view.hint && <p role="status" className="mt-2 truncate px-4 text-center text-[12px] text-warning" title={view.hint}>{view.hint}</p>}
    </CallCard>
  );
}
