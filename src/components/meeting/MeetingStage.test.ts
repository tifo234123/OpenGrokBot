import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { MeetingStage as Stage } from "../../../shared/wire";
import { MeetingStage, meetingMinutes } from "./MeetingStage";

const bot = { name: "Ada", color: "blue" as const };
const stage = (over: Partial<Stage> = {}): Stage => ({ meetingId: "m-1", platform: "teams", phase: "in_meeting", shownAs: "Ada (notes)", people: [], others: 0, ...over });
const draw = (over: Partial<Stage> = {}) => renderToStaticMarkup(createElement(MeetingStage, { stage: stage(over), bot }));
const count = (markup: string, needle: string) => markup.split(needle).length - 1;

describe("MeetingStage", () => {
  it("shows the bot alone while it gets ready and joins, then asks the host to admit it from the lobby", () => {
    for (const phase of ["starting", "joining"] as const) {
      const markup = draw({ phase });
      expect(count(markup, "data-meeting-tile=")).toBe(1);
      expect(markup).not.toContain("Asking to join");
    }
    const lobby = draw({ phase: "lobby" });
    expect(lobby).toContain('data-meeting-phase="lobby"');
    expect(lobby).toContain("In the lobby");
    expect(lobby).toContain("Asking to join");
    expect(lobby).toContain("Admit Ada (notes) from the lobby in Microsoft Teams.");
    expect(lobby).toContain("meeting-lobby-ring");
  });

  it("gives everyone it sees a tile beside its own, folding the rest into one", () => {
    const people = ["Alex Rivera", "Maya Chen", "Kai Tanaka", "Sam Lee", "Noor Ali", "Jo Park", "Lin Wu", "Ana Silva"];
    const markup = draw({ people, others: 8, joinedAt: 0, endedAt: 25 * 60_000 });
    expect(count(markup, 'data-meeting-tile="person"')).toBe(5);
    expect(markup).toContain(">+3<");
    expect(markup).toContain("Others here: 8");
    expect(markup).toContain(">AR<");
    expect(count(draw({ people: people.slice(0, 6) }), 'data-meeting-tile="person"')).toBe(6);
  });

  it("folds to one row of faces once it left, with how long it stayed", () => {
    const markup = draw({ phase: "ended", people: ["Alex Rivera"], joinedAt: 0, endedAt: 12 * 60_000 });
    expect(markup).toContain("data-meeting-row");
    expect(markup).not.toContain("data-meeting-tile=");
    expect(markup).toContain("Left the meeting");
    expect(markup).toContain("12 min");
  });

  it("counts minutes from being let in", () => {
    expect(meetingMinutes({}, 1_000)).toBeNull();
    expect(meetingMinutes({ joinedAt: 0 }, 90_000)).toBe(2);
    expect(meetingMinutes({ joinedAt: 0, endedAt: 60_000 }, 10 * 60_000)).toBe(1);
  });
});
