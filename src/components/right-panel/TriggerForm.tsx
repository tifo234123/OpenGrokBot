import { useState } from "react";

import { t } from "@/lib/i18n";
import type { RoutineSchedule, RoutineScheduleInput } from "@/lib/routines";
import { Select } from "../Select";
import { longDayName, triggerDraftFor, triggerSchedule, type TriggerDraft, type TriggerRepeat } from "./routine-schedule";

const REPEATS: TriggerRepeat[] = ["daily", "weekdays", "weekly", "once"];

export function TriggerForm({ schedule, onDone, onCancel }: {
  schedule: RoutineSchedule | undefined;
  onDone: (schedule: RoutineScheduleInput) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<TriggerDraft>(() => triggerDraftFor(schedule));
  const update = (patch: Partial<TriggerDraft>) => setDraft((current) => ({ ...current, ...patch }));
  return (
    <div data-right-panel-trigger-form="" className="flex flex-col gap-3 p-3">
      <label className="block">
        <span className="right-panel-label">{t("routines.simple.repeat")}</span>
        <Select size="sm" value={draft.repeat} onChange={(event) => update({ repeat: event.target.value as TriggerRepeat })}>
          {REPEATS.map((repeat) => <option key={repeat} value={repeat}>{t(`routines.simple.repeat.${repeat}`)}</option>)}
        </Select>
      </label>
      {draft.repeat === "weekly" && (
        <label className="block">
          <span className="right-panel-label">{t("routines.simple.day")}</span>
          <Select size="sm" value={String(draft.day)} onChange={(event) => update({ day: Number(event.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 0].map((day) => <option key={day} value={String(day)}>{longDayName(day)}</option>)}
          </Select>
        </label>
      )}
      <div className="flex gap-2">
        {draft.repeat === "once" && (
          <label className="block min-w-0 flex-1">
            <span className="right-panel-label">{t("routines.simple.date")}</span>
            <input type="date" className="right-panel-field" value={draft.date} onChange={(event) => update({ date: event.target.value })} />
          </label>
        )}
        <label className="block min-w-0 flex-1">
          <span className="right-panel-label">{t("routines.simple.time")}</span>
          <input type="time" step={60} className="right-panel-field" value={draft.time} onChange={(event) => update({ time: event.target.value })} />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="right-panel-pill right-panel-pill-dark">{t("routines.simple.cancel")}</button>
        <button type="button" data-right-panel-trigger-done="" disabled={!/^\d{2}:\d{2}$/.test(draft.time) || (draft.repeat === "once" && !draft.date)}
          onClick={() => onDone(triggerSchedule(draft))} className="right-panel-pill right-panel-pill-light">{t("routines.simple.done")}</button>
      </div>
    </div>
  );
}
