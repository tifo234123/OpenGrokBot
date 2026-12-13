// The call card and a meeting's stage in the real chat, for screenshots: a local store, a stand-in speech helper and a
// speaker that shows its caption without playing audio. Nothing joins a meeting: the meeting rows are built from
// made-up records. ?view=call|meeting &skin=<id> &color=<bot colour> &body=<mascot body>
//   call: &state=listening|hearing|answering|muted|deck
//   meeting: &phase=starting|joining|lobby|in_meeting|ended
//   live: &state=connecting|talking (a stand-in peer and event channel; nothing reaches OpenAI)
import { useEffect, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChatView } from "../../src/components/ChatView";
import { DesktopCapabilitiesProvider } from "../../src/components/DesktopCapabilities";
import { setAnalyticsEnabled } from "../../src/lib/analytics";
import { startCall } from "../../src/lib/call";
import { initialDesktopCapabilities } from "../../src/lib/desktop";
import { setLocale } from "../../src/lib/i18n";
import type { MausColor } from "../../src/lib/mascot";
import { configureLiveMedia, startLiveCall } from "../../src/lib/live-call-media";
import { applySkin, type SkinId } from "../../src/lib/skins";
import { speaker } from "../../src/lib/tts";
import { BotEditorStore, initialState, reducer, type AppState, type Bot, type Message } from "../../src/state/store";
import { liveCard, meetingStage, notesCard } from "../../server/meetings/cards";
import type { MeetingRecord } from "../../server/meetings/manager";
import "../../src/styles.css";

setLocale("en");
setAnalyticsEnabled(false);
const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "call";
const state = params.get("state") ?? "listening";
const phase = (params.get("phase") ?? "in_meeting") as MeetingRecord["phase"];
const color = (params.get("color") ?? "blue") as MausColor;
const body = (params.get("body") ?? "blob") as Bot["mascotBody"];
applySkin((params.get("skin") ?? "daylight") as SkinId);

type Line = { text?: string; partial?: boolean };
const heard = new Set<(line: Line) => void>();
window.ogb = {
  platform: "darwin",
  getCapabilities: async () => initialDesktopCapabilities(),
  speechStart: async () => {},
  speechStop: async () => {},
  speechFinish: async () => {},
  onSpeechTranscript: (cb: (line: Line) => void) => { heard.add(cb); return () => heard.delete(cb); },
  onSpeechEnd: () => () => {},
} as unknown as typeof window.ogb;
const silentSpeaker = speaker as unknown as { set(next: object): void; speak(text: string): Promise<void> };
silentSpeaker.speak = (text) => {
  silentSpeaker.set({ status: "speaking", botId: "research", caption: text });
  return new Promise(() => {});
};

const now = Date.now();
const said = (id: string, parentId: string | null, role: "user" | "bot", text: string, at = now - 120_000): Message => ({ id, parentId, role, kind: "text", text, at });
const research = {
  id: "research", threadId: "thread-research", name: "Research Bot", title: "", description: "", color, mascotBody: body,
  notifications: true, unread: false, messages: [], voice: "voice-1", modelSelection: { instanceId: "claude", model: "m" },
} as Bot;
const config = { tts: { configured: true, ready: true, voice: "voice-1", provider: "system" } } as AppState["config"];

const record: MeetingRecord = {
  id: "m-preview", botId: "research", botName: "Research Bot", threadId: "thread-research", owner: "research", platform: "meet",
  url: "https://meet.google.com/abc-defg-hij", note: "Launch kickoff", createdAt: now - 15 * 60_000, phase,
  others: phase === "in_meeting" ? 3 : 0, attendees: phase === "in_meeting" || phase === "ended" ? ["Alex Rivera", "Maya Chen", "Kai Tanaka"] : [],
  lines: 42, seq: 0, speech: "eleven", questions: phase === "ended" ? 0 : 1,
  ...(phase === "in_meeting" || phase === "ended" ? { joinedAt: now - 12 * 60_000 } : {}),
  ...(phase === "ended" ? { endedAt: now - 60_000, endReason: "meeting_ended" as const, notes: "posted" as const } : {}),
};

function meetingMessages(): Message[] {
  const asked = said("u1", null, "user", "Can you join the launch kickoff at 10? https://meet.google.com/abc-defg-hij");
  const ok = said("b1", "u1", "bot", "Of course. I'll ask to join as Research Bot (notes); admit me from the lobby.");
  const card = {
    id: "card", parentId: "b1", role: "bot", kind: "widget", at: now - 110_000, serverCard: true,
    text: "Meeting notes", widget: { v: 1, root: liveCard(record, 12) }, meeting: meetingStage(record),
    from: { botId: "research", name: "Research Bot", color },
  } as unknown as Message;
  if (phase !== "ended") return [asked, ok, card];
  const notes = {
    id: "notes", parentId: "card", role: "bot", kind: "widget", at: now - 50_000, serverCard: true, text: "Launch kickoff",
    widget: { v: 1, root: notesCard(record, {
      title: "Launch kickoff", summary: "Testers love how light the headphones are. Comfort and price came up less often.",
      decisions: ["Lead the ads with lightness"], actions: [{ owner: "Maya", item: "Brief the ad agency", due: "Friday" }], questions: [],
    }, 11, "Monday") },
  } as unknown as Message;
  return [asked, ok, card, notes, said("b2", "notes", "bot", "Want me to ping marketing with the action items?", now - 40_000)];
}

function Fixture() {
  const [store, dispatch] = useReducer(reducer, { ...initialState, config, bots: [research], selectedId: "research" });
  const [shown, setShown] = useState<Message[]>(view === "meeting" ? meetingMessages() : [said("m0", null, "bot", "Hi, I'm on the call.")]);
  const value = { state: store, dispatch, flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} };
  useEffect(() => {
    if (view !== "call") return;
    const hear = (text: string) => { for (const cb of heard) cb({ text, partial: true }); };
    const add = (...lines: Message[]) => setShown((current) => [...current, ...lines]);
    const timer = setTimeout(() => {
      if (state === "hearing") hear("Hey, can you join the call at 10?");
      if (state === "answering" || state === "muted") add(said("u1", "m0", "user", "Hey, can you join the call at 10?", Date.now()), said("b1", "u1", "bot", "Of course.", Date.now()));
      if (state === "deck") add(
        said("u1", "m0", "user", "Can you share the deck with the ad agency?", Date.now()),
        said("b1", "u1", "bot", "Sure. Heads up, slide 6 has sensitive financials. Want me to send it without that?", Date.now()),
      );
      if (state === "muted") document.querySelector<HTMLButtonElement>('[data-call-card] button[aria-label="Mute"]')?.click();
    }, 400);
    return () => clearTimeout(timer);
  }, []);
  const bot = { ...research, messages: shown };
  return <BotEditorStore value={value}><main className="flex h-screen flex-col bg-app text-ink"><div className="min-h-0 flex-1"><ChatView bot={bot} /></div></main></BotEditorStore>;
}

function startStandInLiveCall(): void {
  const channel = { readyState: "open", onopen: null as null | (() => void), onmessage: null as null | ((event: { data: string }) => void), send() {}, close() {} };
  const track = { enabled: true, stop() {} };
  configureLiveMedia({
    getUserMedia: () => (state === "connecting" ? new Promise(() => {}) : Promise.resolve({ getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream)),
    createPeer: () => ({
      ontrack: null, onconnectionstatechange: null, localDescription: { sdp: "v=0\r\n" }, iceGatheringState: "complete", connectionState: "connected",
      addTrack() {}, createDataChannel: () => channel, createOffer: async () => ({ type: "offer", sdp: "v=0\r\n" }), setLocalDescription: async () => {},
      setRemoteDescription: async () => {}, addEventListener() {}, removeEventListener() {}, close() {},
    }) as unknown as RTCPeerConnection,
    request: async <T,>(path: string) => (path === "/api/live/session"
      ? { call: { callId: "c-preview", botId: "research", threadId: "thread-research", client: "web", voice: "marin", startedAt: Date.now(), status: "live" }, transport: { sdp: "v=0\r\n" } }
      : {}) as T,
    playRemote: async () => {},
  });
  void startLiveCall({ botId: "research", threadId: "thread-research" });
  if (state === "connecting") return;
  const say = (type: string, delta: string) => channel.onmessage?.({ data: JSON.stringify({ type, delta }) });
  setTimeout(() => {
    channel.onopen?.();
    say("session.input_transcript.delta", "Can you share the deck with the ad agency?");
    setTimeout(() => {
      say("session.output_transcript.delta", "Sure. Heads up, slide 6 has sensitive financials. ");
      say("session.output_transcript.delta", "Want me to send it without that?");
    }, 300);
  }, 300);
}

if (view === "call") startCall("research");
if (view === "live") startStandInLiveCall();
createRoot(document.getElementById("root")!).render(<DesktopCapabilitiesProvider><Fixture /></DesktopCapabilitiesProvider>);
