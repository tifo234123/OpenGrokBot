import { afterEach, describe, expect, it } from "vitest";

import {
  clearTurnsCallRowsForTest, isLocalCallRow, joinTurnsCall, leaveTurnsCall, localTurnsCall, noteTurnsCallLine, turnsCallHeld, turnsCallStartedAt,
  withTurnsCallRows,
} from "./turns-call-log";

afterEach(() => clearTurnsCallRowsForTest());

const settled = () => Promise.resolve();
const ID = "local-turns-ada-1000";

describe("turns-call-log", () => {
  it("keeps a finished call as a local row with both sides of what was said", async () => {
    joinTurnsCall("ada", "t1", 1_000);
    noteTurnsCallLine("ada", "you", " What's on today? ", 2_000);
    noteTurnsCallLine("ada", "bot", "Two meetings.", 3_000);
    expect(localTurnsCall(ID)).toBeUndefined();
    leaveTurnsCall("ada", "t1");
    await settled();
    expect(isLocalCallRow({ id: ID })).toBe(true);
    expect(isLocalCallRow({ id: "m1" })).toBe(false);
    expect(localTurnsCall(ID)?.lines).toEqual([{ at: 2_000, who: "you", text: "What's on today?" }, { at: 3_000, who: "bot", text: "Two meetings." }]);
    expect(turnsCallStartedAt("ada")).toBeUndefined();
  });

  it("leaves no row for a call where nothing was said, or one its conversation refuses", async () => {
    joinTurnsCall("ada", "t1", 1_000);
    leaveTurnsCall("ada", "t1");
    await settled();
    expect(localTurnsCall(ID)).toBeUndefined();
    joinTurnsCall("ada", "t1", 1_000);
    noteTurnsCallLine("ada", "bot", "Hi.", 2_000);
    leaveTurnsCall("ada", "t1", () => false);
    await settled();
    expect(localTurnsCall(ID)).toBeUndefined();
  });

  it("is one call with one row while a second view shows it, and stays open for a view that only moved", async () => {
    joinTurnsCall("ada", "t1", 1_000);
    joinTurnsCall("ada", "t2", 1_500);
    expect(turnsCallStartedAt("ada")).toBe(1_000);
    noteTurnsCallLine("ada", "bot", "Hi.", 2_000);
    leaveTurnsCall("ada", "t1");
    expect(turnsCallHeld("ada", "t1")).toBe(false);
    expect(turnsCallHeld("ada", "t2")).toBe(true);
    await settled();
    expect(localTurnsCall(ID)).toBeUndefined();
    leaveTurnsCall("ada", "t2");
    joinTurnsCall("ada", "t2", 9_000);
    await settled();
    expect(localTurnsCall(ID)).toBeUndefined();
    leaveTurnsCall("ada", "t2");
    await settled();
    expect(localTurnsCall(ID)?.lines).toHaveLength(1);
    expect(localTurnsCall("local-turns-ada-1500")).toBeUndefined();
  });

  it("keeps the last 200 lines of a call and the last 50 calls of a conversation", async () => {
    joinTurnsCall("ada", "t1", 1_000);
    for (let line = 0; line < 205; line += 1) noteTurnsCallLine("ada", "bot", `line ${line}`, 2_000 + line);
    leaveTurnsCall("ada", "t1");
    await settled();
    expect(localTurnsCall(ID)?.lines).toHaveLength(200);
    expect(localTurnsCall(ID)?.lines[0]?.text).toBe("line 5");
    for (let call = 0; call < 50; call += 1) {
      joinTurnsCall("ada", "t1", 5_000 + call);
      noteTurnsCallLine("ada", "bot", "Hi.");
      leaveTurnsCall("ada", "t1");
      await settled();
    }
    expect(localTurnsCall(ID)).toBeUndefined();
    expect(localTurnsCall("local-turns-ada-5000")).toBeDefined();
    expect(localTurnsCall("local-turns-ada-5049")).toBeDefined();
  });

  it("places each row by when its call ended", () => {
    const rows = [{ id: "a", at: 10 }, { id: "b", at: 30 }];
    expect(withTurnsCallRows(rows, [{ id: "call", at: 20 }]).map((row) => row.id)).toEqual(["a", "call", "b"]);
    expect(withTurnsCallRows(rows, [{ id: "call", at: 40 }]).map((row) => row.id)).toEqual(["a", "b", "call"]);
    expect(withTurnsCallRows(rows, [])).toBe(rows);
  });
});
