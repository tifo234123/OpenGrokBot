// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Routine, RoutineRun } from "@/lib/routines";
import type { Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ dispatch: vi.fn(), api: vi.fn(), loadState: "ready" as string }));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: { ...original.initialState, routinesLoadState: fixture.loadState }, dispatch: fixture.dispatch }) };
});
vi.mock("@/state/api", () => ({ api: (...args: unknown[]) => fixture.api(...args) }));

const { SimplePanelHeading, SimplePanelRoutines } = await import("../ComputerPanelHeading");

const bot = { id: "scout", name: "Scout", title: "", description: "", notifications: true } as Bot;
const NOW = Date.now();
const routine: Routine = {
  id: "r1", name: "Weekly Monday Research Briefing", prompt: "Research the week.", target: "bot", botId: "scout", runOn: "maus",
  enabled: true, schedule: { type: "daily", time: "09:00", weekdays: [1] }, durationMinutes: 30, nextRunAt: null, createdAt: NOW, updatedAt: NOW,
};
const run = (id: string, status: RoutineRun["status"], ago: number): RoutineRun => ({
  id, routineId: "r1", routineName: routine.name, target: "bot", botId: "scout", runOn: "maus", scheduledFor: NOW - ago, status, manual: true, createdAt: NOW - ago,
});

let host: HTMLDivElement;
let root: Root;
const render = (routines: Routine[], runs: RoutineRun[] = []) => flushSync(() => root.render(createElement("div", null,
  createElement(SimplePanelHeading, { botId: bot.id, view: "computer", onChoose: vi.fn(), settingsOpen: false, onSettings: vi.fn(), onClose: vi.fn() }),
  createElement(SimplePanelRoutines, { bot, routines, runs }))));
const q = (selector: string) => host.querySelector<HTMLElement>(selector);
const click = (element: Element | null) => flushSync(() => (element as HTMLElement).click());

beforeEach(() => {
  fixture.dispatch.mockReset();
  fixture.api.mockReset();
  fixture.loadState = "ready";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

describe("Simple's routines in the right panel", () => {
  it("shows one line and Create routine when there are none, and nothing while they load", () => {
    fixture.loadState = "loading";
    render([]);
    expect(q("[data-right-panel-routines-empty]")).toBeNull();
    fixture.loadState = "ready";
    render([]);
    expect(q("[data-right-panel-routines-empty]")!.textContent).toBe("Routines are recurring tasks this bot runs on a schedule.Create routine");
  });

  it("opens the empty form from Create routine under a Routine heading, with its placeholders, no runs and a disabled Test run", () => {
    render([]);
    click(q("[data-right-panel-create-routine]"));
    expect(q("[data-computer-panel-title]")!.textContent).toBe("Routine");
    expect(q("[data-computer-panel-settings]")).toBeNull();
    expect(q("[data-right-panel-view=routine]")!.getAttribute("data-right-panel-routine")).toBe("new");
    expect(q("[data-right-panel-field=routine-name]")!.getAttribute("placeholder")).toBe("Name this routine");
    expect(q("[data-right-panel-field=routine-prompt]")!.getAttribute("placeholder")).toBe("What should this routine do each time it runs?");
    expect(q("[data-right-panel-add-trigger]")!.textContent).toBe("Add trigger");
    expect(q("[data-right-panel-history]")!.textContent).toBe("No runs yet");
    expect((q("[data-right-panel-test-run]") as HTMLButtonElement).disabled).toBe(true);
    click(q("[data-computer-panel-back]"));
    expect(q("[data-right-panel-view]")).toBeNull();
  });

  it("lists a routine by name and schedule, and opens it with its trigger and the zone it runs in", () => {
    render([routine]);
    const row = q('[data-panel-routine="r1"]')!;
    expect(row.textContent).toBe("Weekly Monday Research BriefingEvery Monday at 9:00 AM");
    click(row);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(q("[data-right-panel-trigger]")!.textContent).toBe(`Every Monday at 9:00 AM (${zone})`);
    expect((q("[data-right-panel-field=routine-name]") as HTMLInputElement).value).toBe(routine.name);
  });

  it("starts a test run and reads Running… until it ends, with the running run first under a spinning gear", () => {
    render([routine]);
    click(q('[data-panel-routine="r1"]'));
    click(q("[data-right-panel-test-run]"));
    expect(fixture.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ type: "runRoutine", routineId: "r1" }));
    expect(q("[data-right-panel-test-run]")!.textContent).toBe("Running…");
    render([routine], [run("a", "completed", 29 * 60_000), run("b", "running", 1_000)]);
    const rows = [...host.querySelectorAll("[data-right-panel-run]")];
    expect(rows.map((row) => [row.getAttribute("data-right-panel-run"), row.textContent])).toEqual([["running", "Just now"], ["completed", "29 min ago"]]);
    expect(rows[0]!.querySelector("svg")!.getAttribute("class")).toContain("right-panel-spin");
  });

  it("turns the routine off from Active, saves a changed name on blur, and deletes it back to the bot view", () => {
    render([routine]);
    click(q('[data-panel-routine="r1"]'));
    click(q('[role="switch"]'));
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "updateRoutine", routineId: "r1", patch: { enabled: false } });
    const name = q("[data-right-panel-field=routine-name]") as HTMLInputElement;
    flushSync(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "Monday brief");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    flushSync(() => name.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "updateRoutine", routineId: "r1", patch: { name: "Monday brief" } });
    click(q("[data-right-panel-delete]"));
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "deleteRoutine", routineId: "r1" });
    expect(q("[data-right-panel-view]")).toBeNull();
  });

  it("saves a new routine once it has a name, an instruction and a trigger, then shows it", async () => {
    fixture.api.mockResolvedValue({ routine: { ...routine, id: "r9" } });
    render([]);
    click(q("[data-right-panel-create-routine]"));
    const type = (selector: string, value: string) => {
      const field = q(selector) as HTMLInputElement;
      const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      flushSync(() => {
        Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
      flushSync(() => field.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    };
    type("[data-right-panel-field=routine-name]", "Brief");
    type("[data-right-panel-field=routine-prompt]", "Research the week.");
    expect(fixture.api).not.toHaveBeenCalled();
    click(q("[data-right-panel-add-trigger]"));
    click(q("[data-right-panel-trigger-done]"));
    expect(fixture.api).toHaveBeenCalledWith("/api/routines", { method: "POST", body: JSON.stringify({
      name: "Brief", prompt: "Research the week.", botId: "scout", enabled: true, schedule: { type: "daily", time: "09:00", weekdays: [0, 1, 2, 3, 4, 5, 6] },
    }) });
    await vi.waitFor(() => expect(fixture.dispatch).toHaveBeenCalledWith({ type: "routinePatched", routine: { ...routine, id: "r9" } }));
  });
});
