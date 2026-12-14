import { describe, expect, it } from "vitest";
import { chatEvent, handoffSide } from "./chat-events";
import type { WireMessage } from "../../shared/wire.ts";

type Card = NonNullable<WireMessage["card"]>;
const routine = (operation: unknown, extra: Partial<Card> = {}, undoName?: string) => ({
  kind: "options" as const,
  card: {
    title: "", subtitle: "", options: [], answered: "allow",
    routineRequest: { version: 1, requestId: "r", botId: "b", threadId: "t", createdAt: 0, operation, ...(undoName ? { undo: { name: undoName } } : {}) },
    ...extra,
  } as unknown as Card,
});
const profile = (changes: Record<string, unknown>, targetBotId = "b") => ({
  kind: "options" as const,
  card: { title: "", subtitle: "", options: [], answered: "allow", profileRequest: { targetBotId, changes } } as unknown as Card,
});

describe("chatEvent", () => {
  it("names a routine the bot created or changed", () => {
    expect(chatEvent(routine({ action: "create", routine: { name: "Weekly brief" } }), "b")).toEqual({ kind: "routine", action: "created", name: "Weekly brief" });
    expect(chatEvent(routine({ action: "update", changes: {} }, {}, "Weekly brief"), "b")).toEqual({ kind: "routine", action: "updated", name: "Weekly brief" });
    expect(chatEvent(routine({ action: "pause" }, {}, "Daily"), "b")).toEqual({ kind: "routine", action: "paused", name: "Daily" });
    expect(chatEvent(routine({ action: "delete" }, {}, "Daily"), "b")).toEqual({ kind: "routine", action: "deleted", name: "Daily" });
  });

  it("keeps the card for a run started by hand, an undone or unanswered change, and one with no name", () => {
    expect(chatEvent(routine({ action: "run_now" }, {}, "Daily"), "b")).toBeNull();
    expect(chatEvent(routine({ action: "create", routine: { name: "Daily" } }, { undone: true }), "b")).toBeNull();
    expect(chatEvent(routine({ action: "create", routine: { name: "Daily" } }, { answered: undefined }), "b")).toBeNull();
    expect(chatEvent(routine({ action: "update", changes: {} }), "b")).toBeNull();
  });

  it("says a bot renamed itself only when the name is all that changed", () => {
    expect(chatEvent(profile({ name: "Sales Outbound" }), "b")).toEqual({ kind: "renamed", name: "Sales Outbound" });
    expect(chatEvent(profile({ name: "Sales Outbound", title: "SDR" }), "b")).toBeNull();
    expect(chatEvent(profile({ name: "Sales Outbound" }, "other"), "b")).toBeNull();
  });
});

describe("handoffSide", () => {
  it("reads the reply's own row as Message from and every other hand-off row as Messaged", () => {
    expect(handoffSide({ roomRequest: { id: "h", phase: "result" } })).toBe("message-from");
    expect(handoffSide({ roomRequest: { id: "h", phase: "request" } })).toBe("messaged");
    expect(handoffSide({})).toBe("messaged");
  });
});
