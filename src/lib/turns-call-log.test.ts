import { afterEach, describe, expect, it } from "vitest";

import { clearTurnsCallRowsForTest, isLocalCallRow, localTurnsCall, recordTurnsCall, withTurnsCallRows } from "./turns-call-log";

afterEach(() => clearTurnsCallRowsForTest());

describe("turns-call-log", () => {
  it("keeps a finished call as a local row with its length and what the bot said", () => {
    recordTurnsCall({ botId: "ada", threadId: "t1", startedAt: 1_000, endedAt: 98_400, spoken: [{ at: 2_000, text: "Hi there." }] });
    const id = "local-turns-ada-1000";
    expect(isLocalCallRow({ id })).toBe(true);
    expect(isLocalCallRow({ id: "m1" })).toBe(false);
    expect(localTurnsCall(id)).toEqual({ startedAt: 1_000, endedAt: 98_400, seconds: 97, spoken: [{ at: 2_000, text: "Hi there." }] });
  });

  it("places each row by when its call ended", () => {
    const rows = [{ id: "a", at: 10 }, { id: "b", at: 30 }];
    expect(withTurnsCallRows(rows, [{ id: "call", at: 20 }]).map((row) => row.id)).toEqual(["a", "call", "b"]);
    expect(withTurnsCallRows(rows, [{ id: "call", at: 40 }]).map((row) => row.id)).toEqual(["a", "b", "call"]);
    expect(withTurnsCallRows(rows, [])).toBe(rows);
  });
});
