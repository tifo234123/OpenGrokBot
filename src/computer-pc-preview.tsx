// Dev-only gallery of the bot working on this computer in Simple mode, served at /computer-pc-preview.html; not in the
// packaged app. Frames are drawn here on a canvas (a stand-in desktop, never the real screen) and pushed as live frames.
// ?view=cards|chat|thumb|expanded|starting|pointers&skin=midnight|carbon. window.pcPreview moves the pointers, says words
// and draws marks for frame captures; `pointers` is two bots and the person on one 960px screen, driven by pcPreview.scene.
import { StrictMode, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { PcMark, PcPointerFrame, SignInRequestCardData } from "../shared/wire";
import { ChatView } from "@/components/ChatView";
import { HandoffCard } from "@/components/HandoffCard";
import { PcExpandedView } from "@/components/computer-card/PcExpandedView";
import { PcThumbnail } from "@/components/computer-card/PcThumbnail";
import { ScreenMarks } from "@/components/computer-card/ScreenMarks";
import { ScreenPointers, type BotOnScreen } from "@/components/computer-card/ScreenPointers";
import { setAdvancedMode } from "@/lib/interface-mode";
import { publishLiveFrame } from "@/lib/live-events";
import { applyPointerFrame, pointerTone, type PcPointers } from "@/lib/pc-screen";
import { applySkinChoice, SKIN_IDS, type SkinId } from "@/lib/skins";
import { initialState, StoreContext, type AppState, type Bot, type Message } from "@/state/store";
import "./styles.css";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "cards";
const skin = params.get("skin") ?? "midnight";
setAdvancedMode(false);
applySkinChoice(SKIN_IDS.includes(skin as SkinId) ? (skin as SkinId) : "midnight");

const AT = Date.now() - 6 * 60_000;
const THREAD = "pepper-forms";
const INSTRUCTION = "Enter the code from your authenticator app, then press I'm done.";

function desktop(tick: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = 1280; canvas.height = 800;
  const g = canvas.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 1280, 800);
  sky.addColorStop(0, "#1d3b5a"); sky.addColorStop(1, "#4a6f73");
  g.fillStyle = sky; g.fillRect(0, 0, 1280, 800);
  g.fillStyle = "#e9ecef"; g.fillRect(160, 90, 960, 600);
  g.fillStyle = "#d5d9de"; g.fillRect(160, 90, 960, 36);
  g.fillStyle = "#33373d"; g.font = "15px Arial"; g.fillText("Account settings - Example Bank", 180, 114);
  g.fillStyle = "#ffffff"; g.fillRect(420, 220, 440, 300);
  g.strokeStyle = "#c4c9cf"; g.strokeRect(420, 220, 440, 300);
  g.fillStyle = "#22262b"; g.font = "bold 22px Arial"; g.fillText("Two-step verification", 470, 270);
  g.font = "15px Arial"; g.fillStyle = "#4b5159"; g.fillText("Enter the 6-digit code from your app", 470, 305);
  g.strokeStyle = "#8d949c"; g.strokeRect(470, 330, 340, 44);
  g.fillStyle = "#2f6fdb"; g.fillRect(470, 410, 340, 44);
  g.fillStyle = "#ffffff"; g.font = "bold 16px Arial"; g.fillText("Verify", 615, 438);
  g.fillStyle = "#11151a"; g.fillRect(0, 760, 1280, 40);
  g.fillStyle = "#cfd3d8"; g.font = "13px Arial"; g.fillText(`10:${String(24 + (tick % 30)).padStart(2, "0")}`, 1220, 785);
  return canvas.toDataURL("image/jpeg", 0.8);
}
const pixels = (url: string) => url.slice(url.indexOf(",") + 1);

const message = (id: string, minutes: number, fields: Partial<Message>): Message =>
  ({ id, at: AT + minutes * 60_000, role: "bot", kind: "text", text: "", ...fields }) as Message;
const handoff = (fields: Partial<SignInRequestCardData> = {}): SignInRequestCardData => ({
  url: "", site: "", place: "local", instruction: INSTRUCTION, need: "sign_in", expiresAt: Date.now() + 28 * 60_000, ...fields,
});
const opening = [
  message("ask", 0, { role: "user", text: "Turn on two-step verification for my bank account." }),
  message("reply", 1, { text: "The settings page is open on your computer. It needs a code from your phone; over to you for that one step." }),
];
function bot(id: string, rows: Message[], busy = false): Bot {
  return {
    title: "", description: "", notifications: true, unread: false, modelSelection: { instanceId: "claude", model: "m" }, computer: "local",
    id, name: "Pepper", color: "orange", threadId: THREAD, mainThreadId: THREAD, busy, activity: busy ? "working" : "waiting-on-you",
    tasks: [{ threadId: THREAD, title: "Bank settings", createdAt: AT }], messages: [...opening, ...rows],
  } as unknown as Bot;
}

/** Keeps only the control lease, so Take over really turns the badge to You're in control. */
function Store({ bots, held, children }: { bots: Bot[]; held?: boolean; children: ReactNode }) {
  const [control, setControl] = useState<AppState["computerControl"]>(() =>
    held ? Object.fromEntries(bots.map((one) => [one.id, { held: true, helpReason: null, help: null }])) : {});
  const state: AppState = { ...initialState, bots, selectedId: bots[0]!.id, connected: true, computerControl: control };
  const dispatch = (action: { type: string; botId?: string; held?: boolean }) => {
    if (action.type === "computerControl" && action.botId) setControl((now) => ({ ...now, [action.botId!]: { held: action.held === true, helpReason: null, help: null } }));
  };
  const value = { state, dispatch: dispatch as never, flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

const STATES = [
  { id: "needed", label: "Action needed", rows: [message("card", 2, { kind: "signin", text: INSTRUCTION, signIn: handoff() })] },
  { id: "control", label: "You're in control", held: true, rows: [message("card", 2, { kind: "signin", text: INSTRUCTION, signIn: handoff() })] },
  { id: "working", label: "Working", busy: true, rows: [message("card", 2, { kind: "signin", text: INSTRUCTION, signIn: handoff({ done: true, resumed: true }) })] },
  { id: "settled", label: "Settled", rows: [message("card", 2, { kind: "signin", text: INSTRUCTION, signIn: handoff({ done: true, resumed: true }) })] },
] as const;

function Cards({ only }: { only: string | null }) {
  return (
    <div className="flex flex-wrap items-start gap-8 p-8" data-preview="cards">
      {STATES.filter((one) => !only || one.id === only).map((one) => {
        const shown = bot(`pepper-${one.id}`, [...one.rows], "busy" in one && one.busy);
        return (
          <div key={one.id} className="w-[440px]" data-state={one.id}>
            <p className="mb-2 text-[12px] text-ink-tertiary">{one.label}</p>
            <Store bots={[shown]} held={"held" in one && one.held}>
              <HandoffCard botId={shown.id} botName="Pepper" threadId={THREAD} message={shown.messages.at(-1)!} showPreview />
            </Store>
          </div>
        );
      })}
    </div>
  );
}

const SCENE_BOTS = [
  { id: "pepper", look: { name: "Pepper", color: "orange" as const, mascotBody: "droplet" as const } },
  { id: "atlas", look: { name: "Atlas", color: "green" as const, mascotBody: "softcube" as const } },
];
type SceneFrame = Omit<PcPointerFrame, "kind" | "threadId">;
let sceneSink: ((frame: SceneFrame) => void) | null = null;

/** Two bots and the person on one picture, each pointer fed the frames the live wire would carry. */
function Scene() {
  const [state, setState] = useState<Record<string, PcPointers>>({});
  useEffect(() => {
    sceneSink = (frame) => setState((now) => ({ ...now, [frame.botId]: applyPointerFrame(now[frame.botId] ?? { you: null, bot: null }, { ...frame, kind: "pointer", threadId: THREAD }, Date.now()) }));
    return () => { sceneSink = null; };
  }, []);
  const [still] = useState(() => desktop(0));
  const bots: BotOnScreen[] = SCENE_BOTS.map((one) => ({ ...one, pointer: state[one.id]?.bot ?? null }));
  const you = Object.values(state).map((one) => one.you).find(Boolean) ?? null;
  const compact = params.get("compact") === "1";
  const width = Number(params.get("width") ?? 960);
  return (
    <div className="flex h-dvh items-center justify-center bg-app" data-preview="pointers">
      <div className="pc-screen" style={{ width, aspectRatio: "16 / 10", borderRadius: 8 }} data-pc-screen="">
        <img src={still} alt="" className="pc-screen-img" draggable={false} />
        {SCENE_BOTS.map((one) => (
          <ScreenMarks key={one.id} marks={state[one.id]?.marks ?? []} color={pointerTone(one.look).fill} compact={compact} />
        ))}
        <ScreenPointers you={you} bots={bots} compact={compact} />
      </div>
    </div>
  );
}

function Gallery() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (view === "starting") return;
    const send = (n: number) => {
      const png = pixels(desktop(n));
      for (const id of ["pepper", ...STATES.map((one) => `pepper-${one.id}`)]) publishLiveFrame({ kind: "screen", botId: id, threadId: THREAD, png, mime: "image/jpeg", place: "local" });
    };
    const timer = setInterval(() => setTick((n) => { send(n + 1); return n + 1; }), 1000);
    send(0);
    return () => clearInterval(timer);
  }, []);
  void tick;
  if (view === "pointers") return <Scene />;
  const only = params.get("state");
  if (view === "cards") return <Cards only={only} />;
  const picked = STATES.find((one) => one.id === (only ?? "needed"))!;
  const chatBot = bot("pepper", [...picked.rows], "busy" in picked && picked.busy);
  return (
    <Store bots={[chatBot]} held={only === "control"}>
      {view === "chat" ? (
        <div className="flex h-dvh w-full overflow-hidden bg-app text-ink"><div className="flex min-w-0 flex-1 flex-col" data-preview="chat"><ChatView bot={chatBot} /></div></div>
      ) : view === "thumb" ? (
        <div className="flex h-dvh justify-end bg-app"><aside className="w-[380px] border-s border-hairline/40 bg-panel px-5 pt-14" data-preview="thumb">
          <PcThumbnail botId="pepper" threadId={THREAD} bot={chatBot} />
        </aside></div>
      ) : (
        <div className="h-dvh bg-app" data-preview={view}>
          <PcExpandedView botId="pepper" threadId={THREAD} bot={chatBot} from={null} onClose={() => {}} />
        </div>
      )}
    </Store>
  );
}

Object.assign(window, { pcPreview: {
  pointer: (botId: string, who: "you" | "bot", x: number, y: number, at = Date.now(), extra: { click?: boolean; say?: string; speaking?: boolean; marks?: PcMark[] } = {}) =>
    publishLiveFrame({ kind: "pointer", botId, threadId: THREAD, who, x, y, at, ...extra }),
  scene: (frame: Omit<SceneFrame, "at"> & { at?: number }) => sceneSink?.({ ...frame, at: frame.at ?? Date.now() }),
  frame: (botId: string) => publishLiveFrame({ kind: "screen", botId, threadId: THREAD, png: pixels(desktop(0)), mime: "image/jpeg", place: "local" }),
} });

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const path = new URL(url, location.href).pathname;
  if (!path.startsWith("/api/")) return realFetch(input, init);
  const body = path.endsWith("/computer/control") ? { held: true, owned: true, helpReason: null } : {};
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
};

createRoot(document.getElementById("root")!).render(<StrictMode><Gallery /></StrictMode>);
