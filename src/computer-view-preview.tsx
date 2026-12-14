// Dev-only gallery of the bot's full-screen computer, served at /computer-view-preview.html; not in the packaged app. It
// mounts the real page over a drawn stand-in desktop and a mock action point (no server, no desktop connection), so each
// state can be looked at and photographed.
// ?state=boot|watching|control|waiting|menu|trackpad|help  &skin=midnight|daylight  &lang=en
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ComputerScreen, type ComputerControls } from "@/components/computer-view/ComputerScreen";
import { TrackpadArrow } from "@/components/computer-view/TrackpadArrow";
import { WatchedDesktop } from "@/components/computer-view/WatchedDesktop";
import { DesktopCapabilitiesProvider } from "@/components/DesktopCapabilities";
import { noteComputerActionPoint } from "@/lib/computer-view";
import { loadLocale, t } from "@/lib/i18n";
import { setAdvancedMode } from "@/lib/interface-mode";
import { applySkinChoice, SKIN_IDS, type SkinId } from "@/lib/skins";
import "./styles.css";

const params = new URLSearchParams(location.search);
const state = params.get("state") ?? "watching";
const skin = params.get("skin") ?? "midnight";
applySkinChoice(SKIN_IDS.includes(skin as SkinId) ? (skin as SkinId) : "midnight");
setAdvancedMode(false);
await loadLocale(params.get("lang") ?? "en");

const MOCK_BOT = { id: "preview-bot", name: "Scout", color: "blue", busy: state === "watching" } as const;
const MOCK_DESKTOP = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9aa3ad"/><stop offset="1" stop-color="#4b525a"/></linearGradient></defs>
  <rect width="1280" height="776" fill="url(#g)"/><rect y="776" width="1280" height="24" fill="#1d1f22"/>
  <rect x="160" y="120" width="960" height="560" rx="8" fill="#f4f5f7"/><rect x="160" y="120" width="960" height="40" rx="8" fill="#dfe2e6"/>
  <rect x="200" y="200" width="520" height="24" rx="4" fill="#c9ced4"/><rect x="200" y="250" width="380" height="16" rx="4" fill="#dde1e5"/>
</svg>`)}`;

const MOCK_CONTROLS: ComputerControls = {
  ready: true,
  type: () => undefined,
  copyToDevice: async () => "empty",
  pasteFromDevice: async () => "pasted",
  focusDesktop: () => undefined,
  trackpadAvailable: true,
  trackpad: state === "trackpad" || state === "menu",
  onTrackpadChange: () => undefined,
  onRecentre: () => undefined,
  notice: null,
  onHandBack: () => undefined,
  handBackBusy: false,
  answerWaitingBot: state === "waiting" ? { run: () => undefined, busy: false } : undefined,
};

function Preview() {
  const [booted, setBooted] = useState(state !== "boot");
  useEffect(() => {
    noteComputerActionPoint(MOCK_BOT.id, { x: 0.42, y: 0.18 });
    if (state !== "boot") return;
    const timer = setTimeout(() => setBooted(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (state === "menu") document.querySelector<HTMLElement>("[data-computer-actions]")?.click();
    if (state === "help") document.querySelector<HTMLElement>("[data-computer-help-button]")?.click();
  }, []);
  const controlled = state === "control" || state === "menu" || state === "trackpad" || state === "waiting";
  return (
    <div className="computer-screen">
      <ComputerScreen
        bot={MOCK_BOT}
        name={MOCK_BOT.name}
        status={controlled ? t("computer.inControl") : t(MOCK_BOT.busy ? "computerView.status.working" : "computerView.status.idle")}
        backLabel={t("desktopViewer.exitFullscreen")}
        onBack={() => undefined}
        stage={(
          <>
            <WatchedDesktop src={booted ? MOCK_DESKTOP : null} alt="" botId={state === "trackpad" ? undefined : MOCK_BOT.id} />
            {state === "trackpad" && <TrackpadArrow pointer={{ x: 0.3, y: 0.3 }} frame={{ left: 0, top: 0, width: 1000, height: 600 }} />}
          </>
        )}
        controls={controlled ? MOCK_CONTROLS : undefined}
        onTakeControl={() => undefined}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DesktopCapabilitiesProvider>
      <Preview />
    </DesktopCapabilitiesProvider>
  </StrictMode>,
);
