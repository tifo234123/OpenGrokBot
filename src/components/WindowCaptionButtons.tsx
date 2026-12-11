import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Minus, Square, Copy, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { subscribeSkin } from "@/lib/skins";

const wornSkin = () => document.documentElement.dataset.skin;

/** The Glass skin draws the window's buttons as three lights at the left end of the frame bar, the way the glass
 * windows it is modelled on do; WindowFrameBar makes room for them there. */
export function useCaptionLights(): boolean {
  return useSyncExternalStore(subscribeSkin, wornSkin, () => undefined) === "glass";
}

/** Drawn by the renderer because the WCO overlay API cannot style hover. They fill the right end of the window frame's
 * top bar (WindowFrameBar), which keeps their width clear. */
export function WindowCaptionButtons({ visible }: { visible: boolean }) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const controls = window.ogb?.windowControls;
    if (!controls) return;
    let alive = true;
    void controls.state().then(({ maximized }) => {
      if (alive) setMaximized(maximized);
    });
    const unsubscribe = controls.onMaximizedChanged((value) => setMaximized(value));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const lights = useCaptionLights();
  if (!visible) return null;
  const controls = window.ogb?.windowControls;
  if (lights) return <CaptionLights maximized={maximized} />;

  // SAFETY: Electron's -webkit-app-region is not in React's CSSProperties type; the renderer accepts it as an inline
  // style.
  const noDrag = { WebkitAppRegion: "no-drag" } as CSSProperties;
  const captionButton = cn(
    "flex h-10 w-11 items-center justify-center text-ink-secondary",
    "hover:bg-raised hover:text-ink active:bg-raised/60",
  );

  return (
    <div
      aria-hidden
      style={noDrag}
      // z-40: above docked panels (z-20/z-40, earlier in the DOM); centre-screen modals (z-50) still paint over.
      className="absolute right-0 top-0 z-40 flex items-stretch"
    >
      <button
        type="button"
        aria-label={t("window.minimize")}
        title={t("window.minimize")}
        className={captionButton}
        onClick={() => void controls?.minimize()}
      >
        <Minus size={14} />
      </button>
      <button
        type="button"
        aria-label={maximized ? t("window.restore") : t("window.maximize")}
        title={maximized ? t("window.restore") : t("window.maximize")}
        className={captionButton}
        onClick={() => void controls?.toggleMaximize()}
      >
        {maximized ? <Copy size={11} /> : <Square size={11} />}
      </button>
      <button
        type="button"
        aria-label={t("window.close")}
        title={t("window.close")}
        className={cn(captionButton, "hover:bg-danger/25 hover:text-danger")}
        onClick={() => void controls?.close()}
      >
        <X size={15} />
      </button>
    </div>
  );
}

const LIGHT = "group/light flex size-3 items-center justify-center rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.25)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const GLYPH = "text-black/60 opacity-0 transition-opacity group-hover/lights:opacity-100 group-focus-within/lights:opacity-100 touch:opacity-100";

function CaptionLights({ maximized }: { maximized: boolean }) {
  const controls = window.ogb?.windowControls;
  // SAFETY: as above, -webkit-app-region is missing from React's CSSProperties.
  const noDrag = { WebkitAppRegion: "no-drag" } as CSSProperties;
  return (
    <div aria-hidden style={noDrag} data-caption-lights className="group/lights absolute left-3 top-[14px] z-40 flex items-center gap-2">
      <button type="button" aria-label={t("window.close")} title={t("window.close")} className={cn(LIGHT, "bg-[#ff5f57]")} onClick={() => void controls?.close()}>
        <X size={8} strokeWidth={3} className={GLYPH} />
      </button>
      <button type="button" aria-label={t("window.minimize")} title={t("window.minimize")} className={cn(LIGHT, "bg-[#febc2e]")} onClick={() => void controls?.minimize()}>
        <Minus size={8} strokeWidth={3} className={GLYPH} />
      </button>
      <button
        type="button"
        aria-label={maximized ? t("window.restore") : t("window.maximize")}
        title={maximized ? t("window.restore") : t("window.maximize")}
        className={cn(LIGHT, "bg-[#28c840]")}
        onClick={() => void controls?.toggleMaximize()}
      >
        {maximized ? <Copy size={7} strokeWidth={3} className={GLYPH} /> : <Square size={6} strokeWidth={3} className={GLYPH} />}
      </button>
    </div>
  );
}
