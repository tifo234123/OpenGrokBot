import { isCountedSkip, type RoutineRun, type RoutineSchedule, type RoutineScheduleInput } from "@/lib/routines";
import { intlLocale, t } from "@/lib/i18n";
import { atLocalTime, niceTime, scheduleLabel } from "@/lib/schedule-label";
import { routineRunTime } from "@/lib/routine-display";

export type TriggerRepeat = "daily" | "weekdays" | "weekly" | "once";
export interface TriggerDraft {
  repeat: TriggerRepeat;
  /** Sunday = 0. */
  day: number;
  /** "HH:MM", local wall clock. */
  time: string;
  /** "YYYY-MM-DD", local; only read when `repeat` is "once". */
  date: string;
}

const WEEKDAYS = [1, 2, 3, 4, 5];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export function longDayName(day: number): string {
  return new Date(2026, 0, 4 + day).toLocaleDateString(intlLocale(), { weekday: "long" });
}

/** "Every Monday at 9:00 AM" for a one-day weekly schedule; every other schedule reads as everywhere else in the app. */
export function simpleScheduleLabel(schedule: RoutineSchedule): string {
  if (schedule.type === "daily" && schedule.weekdays.length === 1) {
    return t("routines.simple.weeklyAt", { day: longDayName(schedule.weekdays[0]!), time: niceTime(atLocalTime(Date.now(), schedule.time)) });
  }
  return scheduleLabel(schedule);
}

/** The zone a schedule's wall clock is read in: a cron schedule carries its own, a usage-limit reset has none. */
export function scheduleTimeZone(schedule: RoutineSchedule, localZone = Intl.DateTimeFormat().resolvedOptions().timeZone): string | null {
  if (schedule.type === "limit_reset") return null;
  if (schedule.type === "cron") return schedule.timeZone;
  return localZone;
}

const pad = (value: number) => String(value).padStart(2, "0");
const localDate = (at: number) => {
  const date = new Date(at);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const localTime = (at: number) => {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A schedule the trigger form can't draw (cron, interval, limit reset) opens on the form's default, 9:00 AM daily. */
export function triggerDraftFor(schedule: RoutineSchedule | undefined, now = Date.now()): TriggerDraft {
  const today = new Date(now).getDay();
  const base: TriggerDraft = { repeat: "daily", day: today, time: "09:00", date: localDate(now) };
  if (!schedule) return base;
  if (schedule.type === "once") return { ...base, repeat: "once", time: localTime(schedule.at), date: localDate(schedule.at), day: new Date(schedule.at).getDay() };
  if (schedule.type !== "daily") return base;
  const days = [...schedule.weekdays].sort();
  if (days.length === 1) return { ...base, repeat: "weekly", day: days[0]!, time: schedule.time };
  if (days.join(",") === WEEKDAYS.join(",")) return { ...base, repeat: "weekdays", time: schedule.time };
  return { ...base, repeat: "daily", time: schedule.time };
}

export function triggerSchedule(draft: TriggerDraft): RoutineScheduleInput {
  if (draft.repeat === "once") {
    const [year, month, day] = draft.date.split("-").map(Number);
    const [hour, minute] = draft.time.split(":").map(Number);
    return { type: "once", at: new Date(year!, month! - 1, day!, hour, minute).getTime() };
  }
  const weekdays = draft.repeat === "weekly" ? [draft.day] : draft.repeat === "weekdays" ? WEEKDAYS : ALL_DAYS;
  return { type: "daily", time: draft.time, weekdays };
}

export function runAgo(at: number, now = Date.now()): string {
  const minutes = Math.floor(Math.max(0, now - at) / 60_000);
  if (minutes < 1) return t("routines.simple.justNow");
  if (minutes < 60) return t("routines.simple.minutesAgo", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("routines.simple.hoursAgo", { count: hours });
  return new Date(at).toLocaleDateString(intlLocale(), { month: "short", day: "numeric" });
}

export const RUN_HISTORY_ROWS = 5;

export function runIsActive(run: RoutineRun): boolean {
  return run.status === "queued" || run.status === "running" || run.status === "waiting";
}

/** A routine's newest runs first, without the rows that only count skipped occurrences. */
export function runHistory(routineId: string, runs: readonly RoutineRun[]): RoutineRun[] {
  return runs.filter((run) => run.routineId === routineId && !isCountedSkip(run))
    .sort((a, b) => routineRunTime(b) - routineRunTime(a))
    .slice(0, RUN_HISTORY_ROWS);
}
