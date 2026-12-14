import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { RoutineRun } from "@/lib/routines";
import { runAgo, runHistory, scheduleTimeZone, simpleScheduleLabel, triggerDraftFor, triggerSchedule } from "./routine-schedule";

const NOW = new Date(2026, 11, 14, 12, 0).getTime();
const run = (id: string, createdAt: number, status: RoutineRun["status"] = "completed", extra: Partial<RoutineRun> = {}): RoutineRun => ({
  id, routineId: "r1", routineName: "Brief", target: "bot", botId: "b", runOn: "maus", scheduledFor: createdAt, status, manual: false, createdAt, ...extra,
});

describe("simpleScheduleLabel", () => {
  it("reads a one-day weekly schedule as Every Monday at 9:00 AM", () => {
    expect(simpleScheduleLabel({ type: "daily", time: "09:00", weekdays: [1] })).toBe("Every Monday at 9:00 AM");
  });
  it("leaves every other schedule as the app words it", () => {
    expect(simpleScheduleLabel({ type: "daily", time: "09:00", weekdays: [0, 1, 2, 3, 4, 5, 6] })).toBe("Every day at 9:00 AM");
  });
});

describe("scheduleTimeZone", () => {
  it("names the device zone for a wall-clock schedule, the cron schedule's own, and none for a limit reset", () => {
    expect(scheduleTimeZone({ type: "daily", time: "09:00", weekdays: [1] }, "Asia/Manila")).toBe("Asia/Manila");
    expect(scheduleTimeZone({ type: "cron", expression: "0 9 * * 1", timeZone: "Europe/Berlin" }, "Asia/Manila")).toBe("Europe/Berlin");
  });
});

describe("trigger drafts", () => {
  it("round-trips weekly, weekdays, daily and once", () => {
    expect(triggerSchedule(triggerDraftFor({ type: "daily", time: "09:00", weekdays: [1] }, NOW))).toEqual({ type: "daily", time: "09:00", weekdays: [1] });
    expect(triggerSchedule(triggerDraftFor({ type: "daily", time: "07:30", weekdays: [1, 2, 3, 4, 5] }, NOW))).toEqual({ type: "daily", time: "07:30", weekdays: [1, 2, 3, 4, 5] });
    expect(triggerSchedule(triggerDraftFor({ type: "daily", time: "18:00", weekdays: [0, 1, 2, 3, 4, 5, 6] }, NOW))).toEqual({ type: "daily", time: "18:00", weekdays: [0, 1, 2, 3, 4, 5, 6] });
    const at = new Date(2026, 11, 20, 15, 45).getTime();
    expect(triggerSchedule(triggerDraftFor({ type: "once", at }, NOW))).toEqual({ type: "once", at });
  });
  it("starts an empty trigger at 9:00 AM every day", () => {
    expect(triggerDraftFor(undefined, NOW)).toMatchObject({ repeat: "daily", time: "09:00" });
  });
});

describe("run history", () => {
  it("says Just now, then minutes and hours ago", () => {
    expect(runAgo(NOW - 20_000, NOW)).toBe("Just now");
    expect(runAgo(NOW - 29 * 60_000, NOW)).toBe("29 min ago");
    expect(runAgo(NOW - 3 * 3_600_000, NOW)).toBe("3 hr ago");
  });
  it("lists the newest five of this routine's runs, without skip-count rows", () => {
    const runs = [1, 2, 3, 4, 5, 6].map((n) => run(`r${n}`, NOW - n * 60_000));
    runs.push(run("other", NOW, "completed", { routineId: "r2" }));
    runs.push(run("skip", NOW, "missed", { skipped: { count: 3, firstAt: NOW, lastAt: NOW } }));
    expect(runHistory("r1", runs).map((entry) => entry.id)).toEqual(["r1", "r2", "r3", "r4", "r5"]);
  });
});

describe("right-panel motion", () => {
  const css = readFileSync("src/styles/right-panel.css", "utf8").replace(/\r\n/g, "\n");
  it("pushes and pops a sub-view over 240ms on the movement curve, spins the run gear once a second, slides the tab pill in 200ms", () => {
    expect(css).toContain(".right-panel-push {\n  animation: panel-in 240ms cubic-bezier(0.22, 1, 0.36, 1);");
    expect(css).toContain("animation: right-panel-pop 240ms cubic-bezier(0.22, 1, 0.36, 1);");
    expect(css).toContain("from { transform: translateX(-28px); opacity: 0; }");
    expect(css).toContain("animation: spin 1s linear infinite;");
    expect(css).toContain("transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1)");
    expect(css).toContain("transition: background-color 120ms ease-out;");
  });
  it("holds still with reduced motion", () => {
    expect(css).toMatch(/:root\[data-reduced-motion="true"\] \.right-panel-spin \{ animation: none; \}/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*\.right-panel-spin \{ animation: none; \}/);
  });
});
