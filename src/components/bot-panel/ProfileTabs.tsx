import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Clock } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { usePcFrame, type PcPointers } from "@/lib/pc-screen";
import type { Routine } from "@/lib/routines";
import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { PcScreen } from "../computer-card/PcScreen";
import { PcThumbnail } from "../computer-card/PcThumbnail";
import { RoutinesEmpty } from "../right-panel/RoutinesEmpty";
import { simpleScheduleLabel } from "../right-panel/routine-schedule";
import { useOpenComputer } from "./ComputerTab";
import { PANEL_TABS, TAB_LABEL, type PanelTab } from "./page-registry";

const NO_POINTERS: PcPointers = { you: null, bot: null };

/** Details, Library and Computer as text tabs; the selected one sits in a filled pill that slides to it. */
export function ProfileTabs({ tab, onTab }: { tab: PanelTab; onTab: (tab: PanelTab) => void }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const selected = rowRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (selected) setPill({ left: selected.offsetLeft, width: selected.offsetWidth });
  }, [tab]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const next = PANEL_TABS[(PANEL_TABS.indexOf(tab) + step * rtl + PANEL_TABS.length) % PANEL_TABS.length]!;
    onTab(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-panel-tab="${next}"]`)?.focus();
  };
  return (
    <div ref={rowRef} role="tablist" aria-label={t("botPanel.tab.details")} data-profile-tabs="" onKeyDown={onKeyDown}
      className="relative mx-auto flex w-max items-center gap-1">
      {pill && <span aria-hidden="true" data-profile-tab-pill="" className="profile-tabs-pill absolute inset-y-0 start-0 rounded-full"
        style={{ width: pill.width, transform: `translateX(${pill.left}px)` }} />}
      {PANEL_TABS.map((id) => (
        <button key={id} type="button" role="tab" data-panel-tab={id} aria-selected={id === tab} tabIndex={id === tab ? 0 : -1}
          onClick={() => onTab(id)}
          className={cn("relative h-8 rounded-full px-3.5 text-[14px] font-medium transition-colors duration-[120ms] motion-reduce:transition-none",
            id === tab ? "text-ink" : "text-ink-secondary hover:text-ink")}>
          {t(TAB_LABEL[id])}
        </button>
      ))}
    </div>
  );
}

/** The bot's screen and its routines: the live thumbnail once the computer has shown a frame, before that a placeholder
 * that opens the computer panel. */
export function ProfileComputerTab({ bot, onRoutines }: { bot: Bot; onRoutines: (adding: boolean) => void }) {
  const openComputer = useOpenComputer(bot);
  const frame = usePcFrame(bot.id, bot.threadId);
  const routines = useStoreSelector((s) => s.routines).filter((routine: Routine) => routine.botId === bot.id);
  const loading = useStoreSelector((s) => s.routinesLoadState === "loading");
  const caption = t("computer.screenOf", { name: bot.name });
  return (
    <div data-panel-tabpanel="computer" className="flex flex-col">
      <div className="mx-auto w-full max-w-[480px]">
        {frame ? <PcThumbnail botId={bot.id} threadId={bot.threadId} bot={bot} /> : (
          <figure className="pc-thumb" data-profile-screen-slot="">
            <PcScreen frame={null} pointers={NO_POINTERS} look={bot} onOpen={() => openComputer()} openLabel={t("botPanel.computer.open")} className="pc-screen-profile" />
            <figcaption dir="auto" className="pc-thumb-caption">{caption}</figcaption>
          </figure>
        )}
      </div>
      {routines.length === 0 ? !loading && <RoutinesEmpty onCreate={() => onRoutines(true)} /> : (
        <section className="mt-6">
          <h3 className="px-1 text-[15px] font-semibold text-ink">{t("routines.simple.list")}</h3>
          <div className="mt-1 flex flex-col">
            {routines.map((routine) => (
              <button key={routine.id} type="button" data-profile-routine={routine.id} onClick={() => onRoutines(false)}
                className="right-panel-row flex w-full items-center gap-3 rounded-lg px-1.5 py-2 text-start">
                <span aria-hidden="true" className={cn("right-panel-clock flex size-7 shrink-0 items-center justify-center rounded-full", routine.enabled ? "text-success" : "text-ink-tertiary")}>
                  <Clock size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold leading-5 text-ink">{routine.name}</span>
                  <span className="block truncate text-[13px] leading-[18px] text-ink-secondary">{simpleScheduleLabel(routine.schedule)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
