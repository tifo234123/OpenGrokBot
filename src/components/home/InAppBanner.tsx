import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { t } from "@/lib/i18n";
import { bannerLineAfterShown, bannerLineWith, EMPTY_BANNER_LINE, registerInAppBanner, type BannerLine } from "@/lib/in-app-banner";
import { useAdvancedMode } from "@/lib/interface-mode";
import { reducedMotion } from "@/lib/onboarding";
import { useShowThreads } from "@/lib/thread-preferences";
import { openThread } from "@/state/thread-navigation";
import { useStoreRef } from "@/state/store-ref";
import { useStoreSelector } from "@/state/store-select";
import type { Notification } from "../../../shared/notification";
import { plainPreviewText } from "../../../shared/plain-preview";

import { BotAvatar } from "../Avatar";
import { Layer } from "../Layer";

export const BANNER_SHOWN_MS = 5000;
const DISMISS_DRAG_PX = 24;

export function InAppBannerHost() {
  const advanced = useAdvancedMode();
  if (advanced) return null;
  return <InAppBanner />;
}

function InAppBanner() {
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const [line, setLine] = useState(EMPTY_BANNER_LINE);
  const latest = useRef(line);
  const change = (next: BannerLine) => {
    latest.current = next;
    setLine(next);
  };
  useEffect(() => registerInAppBanner((note) => {
    const next = bannerLineWith(latest.current, note);
    if (next) change(next);
    return next !== null;
  }), []);
  if (!line.shown) return null;
  const { note, key } = line.shown;
  const done = () => change(bannerLineAfterShown(latest.current));
  return (
    <Layer>
      <Banner key={key} entry={note} onDone={done} onOpen={() => {
        openThread(store.dispatch, { botId: note.botId, threadId: note.threadId }, store.state(), showThreads);
        done();
      }} />
    </Layer>
  );
}

function Banner({ entry, onOpen, onDone }: { entry: Notification; onOpen: () => void; onDone: () => void }) {
  const bot = useStoreSelector((state) => state.bots.find((candidate) => candidate.id === entry.botId));
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const dragged = useRef(false);
  const leave = () => {
    if (reducedMotion()) onDone();
    else setLeaving(true);
  };
  useEffect(() => {
    if (held || leaving) return;
    const timer = setTimeout(leave, BANNER_SHOWN_MS);
    return () => clearTimeout(timer);
  });
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    start.current = event.clientY;
    dragged.current = false;
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (start.current === null) return;
    const pulled = Math.min(0, event.clientY - start.current);
    if (!dragged.current && pulled < -4) {
      dragged.current = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    if (dragged.current) setDrag(pulled);
  };
  const onPointerUp = () => {
    const pulled = drag;
    start.current = null;
    setDrag(0);
    if (pulled <= -DISMISS_DRAG_PX) leave();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") leave();
  };
  const body = plainPreviewText(entry.body);
  return (
    <div role="status" aria-live="polite">
      <div
        data-home-banner={entry.kind}
        data-leaving={leaving || undefined}
        style={drag ? { "--home-banner-drag": `${drag}px` } as React.CSSProperties : undefined}
        onAnimationEnd={() => { if (leaving) onDone(); }}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <button
          type="button"
          onClick={onOpen}
          aria-label={t("home.banner.open", { name: entry.botName, body })}
          className="flex w-full items-center gap-3 rounded-[26px] px-4 py-3.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <span className="flex shrink-0">
            {bot ? <BotAvatar bot={bot} size={38} motion="none" motionKey={0} animated={false} /> : <span className="size-[38px] rounded-full bg-raised" />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-baseline gap-2">
              <span dir="auto" className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-5 text-ink">{entry.botName}</span>
              <span className="shrink-0 text-[13px] leading-5 text-ink-secondary">{t("home.banner.now")}</span>
            </span>
            <span dir="auto" className="line-clamp-2 text-[15px] leading-5 text-ink">{body}</span>
          </span>
        </button>
      </div>
    </div>
  );
}
