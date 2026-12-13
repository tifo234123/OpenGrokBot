import { useCallback, useEffect, useRef, useState } from "react";
import { Hand, Loader2, Minimize2, RefreshCw, Send } from "lucide-react";
import type RFB from "@novnc/novnc";
import { cn } from "@/lib/cn";
import { useComputerActionPoint } from "@/lib/computer-view";
import { copyText } from "@/lib/copy-text";
import { connectDesktop, pasteTextOnDesktop, typeOnDesktop } from "@/lib/desktop-connection";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import type { BotAvatarProps } from "./Avatar";
import { ComputerActionDot } from "./computer-view/ComputerActionDot";
import { ComputerScreen, ComputerStarting, type ClipboardOutcome, type ComputerControls } from "./computer-view/ComputerScreen";
import { TrackpadArrow } from "./computer-view/TrackpadArrow";
import { useDesktopFrame, useDesktopTrackpad } from "./computer-view/use-desktop-trackpad";
import { useCaptionChrome, useDesktopCapabilities } from "./DesktopCapabilities";
import { Layer } from "./Layer";
import { DesktopViewerPill, useDone, useWaitingHelp } from "./viewer-pill-host";

type Connection = "connecting" | "connected" | "disconnected";

const SCREEN_BACKGROUND = { panel: "var(--color-inset)", page: "#000" };

/** The computer the person took control of, live and drivable where they were watching it. */
export function LiveDesktop({ target, threadId, name, poster, expanded, onExpandedChange, onHandBack, handingBack, onUnreachable, botId, bot }: {
  target: string;
  /** The bot whose computer this is: full size, its viewer pill answers that bot's waiting request. */
  botId?: string;
  /** Its mascot heads the full-screen page in Simple mode. */
  bot?: BotAvatarProps["bot"];
  threadId: string;
  name: string;
  /** The last watched frame, shown until the first live one arrives. */
  poster: string | null;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onHandBack: () => void;
  handingBack: boolean;
  /** The desktop never came up, so the person cannot drive it. */
  onUnreachable: () => void;
}) {
  // noVNC keeps the element it was given, so the same one moves between the panel and the full-screen page.
  const [screenElement] = useState(() => {
    const element = document.createElement("div");
    element.className = "absolute inset-0";
    element.setAttribute("role", "application");
    return element;
  });
  const screen = useRef<HTMLElement>(screenElement);
  const rfb = useRef<RFB | null>(null);
  const desktopClipboard = useRef("");
  const [connection, setConnection] = useState<Connection>("connecting");
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState("");
  const [trackpad, setTrackpad] = useState(false);
  const live = useRef(false);
  const { dragProps, noDragStyle } = useCaptionChrome();
  const macInset = useDesktopCapabilities().capabilities.windowChrome === "mac-inset";
  const advanced = useAdvancedMode();
  const page = expanded && !advanced;
  const unreachable = useRef(onUnreachable);
  unreachable.current = onUnreachable;
  const connected = connection === "connected";
  const frame = useDesktopFrame(screen, connected);
  const trackpadPointer = useDesktopTrackpad(screen, { enabled: page && trackpad, connected });
  const actionPoint = useComputerActionPoint(botId);
  const waitingHelp = useWaitingHelp(botId ?? "", false);
  const answer = useDone(waitingHelp, () => onExpandedChange(false));

  useEffect(() => {
    const controller = new AbortController();
    let client: RFB | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const lost = () => {
      setConnection("disconnected");
      if (!live.current) unreachable.current();
      else if (attempt === 0) retry = setTimeout(() => setAttempt(1), 1_000);
    };
    setConnection("connecting");
    void connectDesktop(screen.current!, target, {
      threadId,
      signal: controller.signal,
      events: {
        connected: () => {
          live.current = true;
          setConnection("connected");
        },
        disconnected: lost,
        clipboard: (copied) => { desktopClipboard.current = copied; },
      },
    }).then((connected) => {
      if (controller.signal.aborted) return connected.disconnect();
      client = connected;
      rfb.current = connected;
    }, () => { if (!controller.signal.aborted) lost(); });
    return () => {
      controller.abort();
      clearTimeout(retry);
      client?.disconnect();
      if (rfb.current === client) rfb.current = null;
    };
  }, [target, threadId, attempt]);

  useEffect(() => {
    if (connected) rfb.current?.focus({ preventScroll: true });
  }, [expanded, connected]);

  useEffect(() => {
    if (rfb.current && connected) rfb.current.background = page ? SCREEN_BACKGROUND.page : SCREEN_BACKGROUND.panel;
  }, [page, connected]);

  const hostScreen = useCallback((host: HTMLDivElement | null) => {
    if (host && screenElement.parentElement !== host) host.append(screenElement);
  }, [screenElement]);
  useEffect(() => screenElement.setAttribute("aria-label", t("computer.viewerTitle", { name })), [screenElement, name]);

  const label = t("computer.viewerTitle", { name });
  const pill = (
    <span className="pointer-events-none flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm">
      <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
      {t("computer.inControl")}
    </span>
  );
  const iconButton = "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50";

  const overlays = (
    <>
      {!page && poster && !connected && (
        <img src={poster} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-contain opacity-50" />
      )}
      <div ref={hostScreen} className="absolute inset-0" />
      {page && actionPoint && frame && !trackpad && <ComputerActionDot point={actionPoint} frame={frame} />}
      {page && trackpad && trackpadPointer.pointer && frame && <TrackpadArrow pointer={trackpadPointer.pointer} frame={frame} />}
      {page && trackpad && connected && !trackpadPointer.locked && (
        <div role="status" className="computer-glass pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full px-3 py-1.5 text-[12px]">
          {t("computerView.trackpad.start")}
        </div>
      )}
      {connection === "connecting" && (page ? <ComputerStarting /> : (
        <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-[12px] text-ink-secondary">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          {t("desktopViewer.connecting")}
        </div>
      ))}
      {connection === "disconnected" && (
        <div role="alert" className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 bg-card/95 p-3 text-center text-[12px] text-ink-secondary">
          <span>{t("desktopViewer.disconnected")}</span>
          <button type="button" onClick={() => setAttempt((value) => value + 1)} className="flex items-center gap-1.5 rounded-md bg-control px-3 py-1.5 text-ink hover:bg-raised-hover">
            <RefreshCw size={13} aria-hidden="true" />
            {t("desktopViewer.reconnect")}
          </button>
        </div>
      )}
    </>
  );

  const controls: ComputerControls = {
    ready: connected,
    type: (typed) => { if (rfb.current && connected) typeOnDesktop(rfb.current, typed); },
    copyToDevice: async (): Promise<ClipboardOutcome> => {
      if (!desktopClipboard.current) return "empty";
      return await copyText(desktopClipboard.current) === "copied" ? "copied" : "failed";
    },
    pasteFromDevice: async (): Promise<ClipboardOutcome> => {
      const client = rfb.current;
      if (!client || !connected) return "failed";
      try {
        const local = await navigator.clipboard.readText();
        if (!local) return "empty";
        pasteTextOnDesktop(client, local);
        return "pasted";
      } catch {
        return "failed";
      }
    },
    trackpad,
    onTrackpadChange: setTrackpad,
    onRecentre: trackpadPointer.recentre,
    onDone: waitingHelp ? answer.done : onHandBack,
    doneBusy: handingBack || answer.busy,
  };

  const view = (
    <div
      data-live-desktop
      data-state={connection}
      data-expanded={expanded ? "true" : undefined}
      className={cn(page ? "computer-screen" : expanded ? "fixed inset-0 z-[65] flex flex-col bg-app" : "relative h-full w-full")}
      onKeyDown={(event) => {
        if (!expanded || event.key !== "Escape" || event.target instanceof HTMLCanvasElement || trackpadPointer.locked) return;
        onExpandedChange(false);
      }}
    >
      {page ? (
        <ComputerScreen
          bot={bot}
          name={name}
          status={t(waitingHelp ? "computerView.status.waiting" : "computer.inControl")}
          backLabel={t("desktopViewer.exitFullscreen")}
          onBack={() => onExpandedChange(false)}
          stage={overlays}
          controls={controls}
        />
      ) : (
        <>
          {expanded && (
            <header {...dragProps} className={cn("flex shrink-0 flex-wrap items-center gap-2 border-b border-hairline/40 bg-panel px-3 py-2", macInset && "pl-[86px]")}>
              <span className="min-w-0 truncate text-[13px] font-medium text-ink">{label}</span>
              {pill}
              <form
                style={noDragStyle}
                className="ml-auto flex min-w-0 items-center gap-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!rfb.current || !connected || !text) return;
                  typeOnDesktop(rfb.current, text);
                  setText("");
                }}
              >
                <input
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  maxLength={4096}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder={t("desktopViewer.text")}
                  aria-label={t("desktopViewer.text")}
                  className="w-44 min-w-0 rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-focus max-sm:w-28"
                />
                <button type="submit" disabled={!connected || !text} title={t("desktopViewer.send")} aria-label={t("desktopViewer.send")} className={cn(iconButton, "bg-control text-ink hover:bg-raised-hover")}>
                  <Send size={14} aria-hidden="true" />
                </button>
              </form>
              <button type="button" style={noDragStyle} onClick={() => onExpandedChange(false)} className={cn(iconButton, "bg-control text-ink hover:bg-raised-hover")}>
                <Minimize2 size={14} aria-hidden="true" />
                <span className="max-sm:hidden">{t("desktopViewer.exitFullscreen")}</span>
              </button>
              <button type="button" style={noDragStyle} onClick={onHandBack} disabled={handingBack} className={cn(iconButton, "bg-accent font-medium text-accent-ink hover:brightness-110")}>
                {handingBack ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Hand size={14} aria-hidden="true" />}
                {t("computer.handBack")}
              </button>
            </header>
          )}
          <div className={cn("relative overflow-hidden bg-inset", expanded ? "min-h-0 flex-1" : "h-full w-full")}>
            {overlays}
          </div>
          {expanded && botId && (
            <DesktopViewerPill botId={botId} inControl busy={handingBack} onTake={() => undefined} onStop={onHandBack} onCollapse={() => onExpandedChange(false)} />
          )}
        </>
      )}
    </div>
  );
  return page ? <Layer modal>{view}</Layer> : view;
}
