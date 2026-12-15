import { Minimize2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { t } from "@/lib/i18n";
import { usePcFrame, usePcPointers, type PcPointers } from "@/lib/pc-screen";
import { BotAvatar, type BotAvatarProps } from "../Avatar";
import { PcScreen } from "./PcScreen";

/** The overlay grows out of the picture it was opened from (A18) and shrinks back into it on close. */
export const PC_EXPAND_MS = 140;
/** Frames arriving closer together than this read as live (U5). */
export const PC_LIVE_GAP_MS = 3000;

const reduced = () => document.documentElement.dataset.reducedMotion === "true" || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

/** Where a rect sits relative to `to`, as the transform that puts `to` there. */
export function expandFrom(from: DOMRect, to: DOMRect): string {
  return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}

/** Before the first frame: the bot's mascot in white, which folds into three white dots that wait for the screen. */
export function PcStarting({ bot }: { bot: BotAvatarProps["bot"] }) {
  return (
    <div className="pc-starting" data-pc-starting="">
      <span className="pc-starting-morph" aria-hidden="true">
        <span className="pc-starting-mascot"><BotAvatar bot={{ ...bot, avatarUrl: null, mascotBodyColor: "#ffffff" }} size={37} label="" /></span>
        <span className="pc-dots"><span /><span /><span /></span>
      </span>
      <span className="pc-starting-text">{t("computerView.starting")}</span>
    </div>
  );
}

/** The bot's computer over the whole window, watch-only: the person is at that computer. */
export function PcExpandedView({ botId, threadId, bot, from, onClose, still, pointers: givenPointers }: {
  botId: string;
  threadId?: string;
  bot: BotAvatarProps["bot"] & { name: string };
  from: DOMRect | null;
  onClose: () => void;
  still?: string | null;
  pointers?: PcPointers;
}) {
  const frame = usePcFrame(botId, threadId, still);
  const pointers = usePcPointers(botId, threadId, givenPointers);
  const dialog = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const [frameAt, setFrameAt] = useState<number[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const closing = useRef(false);
  const [startedEmpty] = useState(() => !frame);

  useEffect(() => { if (frame) setFrameAt((times) => [...times.slice(-1), Date.now()]); }, [frame]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const live = still !== undefined ? Boolean(still) : frameAt.length === 2 && frameAt[1]! - frameAt[0]! < PC_LIVE_GAP_MS && now - frameAt[1]! < PC_LIVE_GAP_MS;

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    const box = stage.current;
    if (!from || !box || reduced()) return onClose();
    scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PC_EXPAND_MS, easing: "ease-out", fill: "forwards" });
    box.animate([{ transform: "none" }, { transform: expandFrom(from, box.getBoundingClientRect()) }], { duration: PC_EXPAND_MS, easing: "ease-out", fill: "forwards" })
      .finished.then(onClose, onClose);
  };
  useModalDialog(dialog, close);

  useLayoutEffect(() => {
    const box = stage.current;
    if (!from || !box || reduced()) return;
    const fade = scrim.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PC_EXPAND_MS, easing: "ease-out" });
    const grow = box.animate([{ transform: expandFrom(from, box.getBoundingClientRect()) }, { transform: "none" }], { duration: PC_EXPAND_MS, easing: "ease-out" });
    // A running grow would skew the next measurement of the stage. Cancelling rejects `finished`,
    // which happy-dom creates eagerly and reports as unhandled.
    for (const run of [fade, grow]) run?.finished.catch(() => {});
    return () => { fade?.cancel(); grow.cancel(); };
  }, [from]);

  return createPortal(
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={t("computer.screenOf", { name: bot.name })} tabIndex={-1} className="pc-expanded" data-pc-expanded="">
      <div ref={scrim} className="pc-expanded-scrim" onClick={close} />
      <button type="button" onClick={close} className="pc-expanded-collapse" aria-label={t("computer.pc.collapse")} title={t("computer.pc.collapse")}>
        <Minimize2 size={16} aria-hidden="true" />
      </button>
      {live && <span className="pc-expanded-live" role="img" aria-label={t("computer.pc.live")} />}
      <div ref={stage} className="pc-expanded-stage">
        {frame ? (
          <PcScreen key="frame" frame={frame} pointers={pointers} look={bot} className={startedEmpty ? "pc-screen-expanded pc-first-frame" : "pc-screen-expanded"} />
        ) : <PcStarting bot={bot} />}
      </div>
    </div>,
    document.body,
  );
}
