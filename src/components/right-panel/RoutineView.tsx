import { useRef, useState } from "react";
import { Check, Clock, Plus, Settings, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { routineRunLabel, routineRunTime } from "@/lib/routine-display";
import type { Routine, RoutineInput, RoutineRun, RoutineSchedule, RoutineScheduleInput } from "@/lib/routines";
import { api } from "@/state/api";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { Switch } from "../SettingsPrimitives";
import { closeRoutineView, openRoutineView } from "./right-panel-sub";
import { runAgo, runHistory, runIsActive, scheduleTimeZone, simpleScheduleLabel } from "./routine-schedule";
import { TriggerForm } from "./TriggerForm";

export function scheduleWithZone(schedule: RoutineSchedule): string {
  const zone = scheduleTimeZone(schedule);
  return zone ? `${simpleScheduleLabel(schedule)} (${zone})` : simpleScheduleLabel(schedule);
}

function RunRow({ run }: { run: RoutineRun }) {
  const active = runIsActive(run);
  const ok = run.status === "completed";
  return (
    <li data-right-panel-run={run.status} title={routineRunLabel(run)} className="flex items-center gap-2 px-3 py-2 text-[13px] leading-[18px]">
      <span className="min-w-0 flex-1 truncate text-ink">{runAgo(routineRunTime(run))}</span>
      {active ? <Settings size={14} aria-label={routineRunLabel(run)} className="right-panel-spin shrink-0 text-accent" />
        : ok ? <Check size={14} aria-label={routineRunLabel(run)} className="shrink-0 text-success" />
        : <X size={14} aria-label={routineRunLabel(run)} className="shrink-0 text-danger" />}
    </li>
  );
}

/** Simple's routine in the right panel: one routine's switch, its words, when it runs and its last runs. `routine` is
 * missing for the empty form, which saves the routine once it has a name, an instruction and a trigger. */
export function RoutineView({ bot, routine, runs }: { bot: Bot; routine: Routine | undefined; runs: readonly RoutineRun[] }) {
  const dispatch = useStoreDispatch();
  const [name, setName] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [schedule, setSchedule] = useState<RoutineScheduleInput | null>(null);
  const [editingTrigger, setEditingTrigger] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const creating = useRef(false);
  const history = routine ? runHistory(routine.id, runs) : [];
  const running = starting || history.some(runIsActive);
  const currentName = name ?? routine?.name ?? "";
  const currentPrompt = prompt ?? routine?.prompt ?? "";

  const create = async (next: { name: string; prompt: string; schedule: RoutineScheduleInput | null; enabled: boolean }) => {
    if (creating.current || !next.name.trim() || !next.prompt.trim() || !next.schedule) return;
    creating.current = true;
    const input: RoutineInput = { name: next.name.trim(), prompt: next.prompt.trim(), botId: bot.id, enabled: next.enabled, schedule: next.schedule };
    try {
      const { routine: created } = await api<{ routine: Routine }>("/api/routines", { method: "POST", body: JSON.stringify(input) });
      dispatch({ type: "routinePatched", routine: created });
      openRoutineView(bot.id, created.id);
    } catch (cause) {
      creating.current = false;
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  const update = (patch: Partial<RoutineInput>) => {
    if (routine) dispatch({ type: "updateRoutine", routineId: routine.id, patch });
  };
  const commitText = () => {
    if (!routine) { void create({ name: currentName, prompt: currentPrompt, schedule, enabled }); return; }
    const patch: Partial<RoutineInput> = {};
    if (name !== null && name.trim() && name.trim() !== routine.name) patch.name = name.trim();
    if (prompt !== null && prompt.trim() && prompt.trim() !== routine.prompt) patch.prompt = prompt.trim();
    if (Object.keys(patch).length) update(patch);
    setName(null);
    setPrompt(null);
  };
  const chooseSchedule = (next: RoutineScheduleInput) => {
    setEditingTrigger(false);
    if (routine) update({ schedule: next });
    else { setSchedule(next); void create({ name: currentName, prompt: currentPrompt, schedule: next, enabled }); }
  };
  const remove = () => {
    if (routine) dispatch({ type: "deleteRoutine", routineId: routine.id });
    closeRoutineView(bot.id);
  };
  const testRun = () => {
    if (!routine) return;
    setStarting(true);
    dispatch({ type: "runRoutine", routineId: routine.id, onSettled: () => setStarting(false) });
  };
  const shownSchedule = routine?.schedule ?? (schedule as RoutineSchedule | null);
  const active = routine ? routine.enabled : enabled;

  return (
    <div data-right-panel-view="routine" data-right-panel-routine={routine?.id ?? "new"} className="right-panel-push flex flex-col pt-1">
      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px] font-medium text-ink">
          <Switch checked={active} compact aria-label={t("routines.simple.active")} className="bot-accent-switch"
            onClick={() => routine ? update({ enabled: !routine.enabled }) : setEnabled(!enabled)} />
          <span className="truncate">{t("routines.simple.active")}</span>
        </label>
        <button type="button" data-right-panel-delete="" onClick={remove} className="right-panel-pill right-panel-pill-dark">{t("routines.simple.delete")}</button>
        <button type="button" data-right-panel-test-run="" disabled={!routine || running} onClick={testRun} className="right-panel-pill right-panel-pill-light">
          {running ? t("routines.simple.running") : t("routines.simple.testRun")}
        </button>
      </div>

      <label className="right-panel-label mt-5" htmlFor="right-panel-routine-name">{t("routines.simple.name")}</label>
      <input id="right-panel-routine-name" data-right-panel-field="routine-name" dir="auto" className="right-panel-field" maxLength={120}
        placeholder={t("routines.simple.namePlaceholder")} value={currentName} onChange={(event) => setName(event.target.value)} onBlur={commitText} />
      <label className="right-panel-label mt-4" htmlFor="right-panel-routine-prompt">{t("routines.simple.instruction")}</label>
      <textarea id="right-panel-routine-prompt" data-right-panel-field="routine-prompt" dir="auto" rows={7} className="right-panel-field resize-none"
        placeholder={t("routines.simple.instructionPlaceholder")} value={currentPrompt} onChange={(event) => setPrompt(event.target.value)} onBlur={commitText} />

      <span className="right-panel-label mt-4">{t("routines.simple.whenToRun")}</span>
      <div data-right-panel-when="" className="right-panel-box">
        {editingTrigger ? <TriggerForm schedule={shownSchedule ?? undefined} onDone={chooseSchedule} onCancel={() => setEditingTrigger(false)} />
          : shownSchedule ? (
            <button type="button" data-right-panel-trigger="" onClick={() => setEditingTrigger(true)} title={t("routines.simple.editTrigger")}
              className="right-panel-row flex w-full items-center gap-2 px-3 py-2.5 text-start text-[13px] leading-[18px] text-ink">
              <Clock size={14} aria-hidden="true" className="shrink-0 text-ink-secondary" />
              <span className="min-w-0 flex-1">{scheduleWithZone(shownSchedule)}</span>
            </button>
          ) : (
            <button type="button" data-right-panel-add-trigger="" onClick={() => setEditingTrigger(true)}
              className="right-panel-row flex w-full items-center gap-2 px-3 py-2.5 text-start text-[13px] leading-[18px] text-ink-secondary">
              <Plus size={14} aria-hidden="true" className="shrink-0" />
              {t("routines.simple.addTrigger")}
            </button>
          )}
      </div>

      <span className="right-panel-label mt-4">{t("routines.simple.runHistory")}</span>
      <div data-right-panel-history="" className="right-panel-box">
        {history.length === 0
          ? <p className="px-3 py-2.5 text-[13px] leading-[18px] text-ink-tertiary">{t("routines.simple.noRuns")}</p>
          : <ul className={cn("divide-y divide-hairline/60")}>{history.map((run) => <RunRow key={run.id} run={run} />)}</ul>}
      </div>
      {error && <p role="alert" className="mt-3 text-[12px] leading-4 text-danger">{error}</p>}
    </div>
  );
}
