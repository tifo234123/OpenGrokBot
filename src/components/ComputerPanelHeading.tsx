import { CalendarClock, ChevronLeft, ChevronRight, ChevronsRight, Clock, Plus, Settings } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ComputerPanelView } from "@/lib/computer-panel-view";
import { t } from "@/lib/i18n";
import { routineRunLabel, routineRunTone } from "@/lib/routine-display";
import type { Routine, RoutineRun } from "@/lib/routines";
import { scheduleLabel } from "@/lib/schedule-label";
import { roundButtonCls } from "./bot-panel/rows";
import { PANEL_TABS } from "./computer-panel-tabs";

/** Advanced's way from the panel to the bot's settings, at the start of the panel's top row. */
export function PanelBotSettingsButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} title={t("computer.botSettings")}
      className="absolute left-0 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-secondary hover:bg-control hover:text-ink">
      <Settings size={18} />
    </button>
  );
}

const PANEL_ICON = "flex size-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus";

/** Simple's top row: back to the screen from another view, the title, then the gear that shows where the bot works and
 * the double chevron that closes the panel. */
export function SimplePanelHeading({ botName, view, onChoose, settingsOpen, onSettings, onClose }: {
  botName: string; view: ComputerPanelView; onChoose: (view: ComputerPanelView) => void;
  settingsOpen: boolean; onSettings: () => void; onClose: () => void;
}) {
  const toScreen = view !== "computer";
  const heading = t("remoteDesktop.title", { name: botName });
  return (
    <>
      {toScreen && <button type="button" data-computer-panel-back="screen" onClick={() => onChoose("computer")}
        aria-label={t(PANEL_TABS.computer.label)} title={t(PANEL_TABS.computer.label)} className={cn(roundButtonCls, "absolute start-0 top-1/2 -translate-y-1/2")}>
        <ChevronLeft size={16} aria-hidden="true" className="pointer-events-none rtl:-scale-x-100" />
      </button>}
      <span data-computer-panel-title data-tour="computer-title" title={heading} className="mx-20 truncate text-[14px] font-medium text-ink">{heading}</span>
      <span className="absolute end-0 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
        <button type="button" data-computer-panel-settings aria-pressed={settingsOpen} onClick={onSettings} aria-label={t("computer.botSettings")} title={t("computer.botSettings")}
          className={cn(PANEL_ICON, settingsOpen && "bg-ink/[0.06] text-ink")}>
          <Settings size={17} aria-hidden="true" />
        </button>
        <button type="button" data-computer-panel-close onClick={onClose} aria-label={t("computer.close")} title={t("computer.close")} className={PANEL_ICON}>
          <ChevronsRight size={18} aria-hidden="true" className="rtl:-scale-x-100" />
        </button>
      </span>
    </>
  );
}

/** Simple's routines under the bot's screen: one row each, its clock, name and when it runs, and + for a new one. */
export function SimplePanelRoutines({ routines, onOpen }: { routines: ReadonlyArray<Pick<Routine, "id" | "name" | "schedule" | "enabled">>; onOpen: () => void }) {
  return (
    <section data-computer-panel-routines="" className="mt-6">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-[15px] font-medium text-ink">{t("computer.tab.routines")}</h3>
        <button type="button" onClick={onOpen} aria-label={t("routines.newRoutine")} title={t("routines.newRoutine")} className={PANEL_ICON}>
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-1 flex flex-col">
        {routines.map((routine) => (
          <button key={routine.id} type="button" data-panel-routine={routine.id} onClick={onOpen}
            className="flex w-full items-start gap-3 rounded-lg px-1 py-2 text-start transition-colors hover:bg-ink/[0.04]">
            <Clock size={17} aria-hidden="true" className={cn("mt-0.5 shrink-0", routine.enabled ? "text-success" : "text-ink-tertiary")} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] leading-5 text-ink">{routine.name}</span>
              <span className="block truncate text-[13px] leading-5 text-ink-secondary">{scheduleLabel(routine.schedule)}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function SimplePanelLinks({ views, onChoose }: { views: ComputerPanelView[]; onChoose: (view: ComputerPanelView) => void }) {
  if (views.length === 0) return null;
  return (
    <div data-computer-panel-links="" className="mt-3 divide-y divide-ink/[0.05] overflow-hidden rounded-xl bg-card">
      {views.map((view) => {
        const { Icon, label } = PANEL_TABS[view];
        return (
          <button key={view} type="button" data-computer-panel-link={view} onClick={() => onChoose(view)}
            className="flex w-full items-center gap-2.5 px-4 py-3 text-start text-[14px] text-ink transition-colors duration-[120ms] hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus active:bg-ink/[0.08] motion-reduce:transition-none">
            <Icon size={16} aria-hidden="true" className="shrink-0 text-ink-secondary" />
            <span className="min-w-0 flex-1 truncate">{t(label)}</span>
            <ChevronRight size={12} aria-hidden="true" className="shrink-0 text-ink-secondary rtl:-scale-x-100" />
          </button>
        );
      })}
    </div>
  );
}

/** Advanced's way into the routines: how many there are, and the one running now. */
export function PanelRoutinesCard({ count, run, onOpen }: { count: number; run: RoutineRun | undefined; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="mt-4 flex w-full items-start gap-3 rounded-xl bg-card p-4 text-left hover:bg-raised">
      <CalendarClock size={17} className="mt-0.5 shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium text-ink">{t("computer.tab.routines")} <span className="ml-1 text-[11px] text-ink-secondary">{count}</span></span>
        <span className={cn("mt-1 block truncate text-[12px]", run ? routineRunTone(run) : "text-ink-secondary")}>{run ? `${run.routineName} · ${routineRunLabel(run)}` : t("computer.routines.openTitle")}</span>
      </span>
      <ChevronRight size={14} className="shrink-0 text-ink-secondary rtl:-scale-x-100" aria-hidden="true" />
    </button>
  );
}
