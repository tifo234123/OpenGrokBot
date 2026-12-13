import { describe, expect, it } from "vitest";

import { chatOptionsPatch, createTemporaryChats } from "./temporary-chats.ts";

describe("chatOptionsPatch", () => {
  it("turns history off before the person's first message, even after a greeting", () => {
    expect(chatOptionsPatch({ temporary: true }, [{ role: "bot" }], {})).toEqual({ ok: true, patch: { temporary: true } });
  });

  it("refuses to turn history off once the person has written, and turns it on at any time", () => {
    const refused = chatOptionsPatch({ temporary: true }, [{ role: "user" }], {});
    expect(refused).toMatchObject({ ok: false, status: 409, errorKey: "serverError.history.offAfterFirstMessage" });
    expect(chatOptionsPatch({ temporary: true }, [{ role: "user" }], { temporary: true })).toEqual({ ok: true, patch: { temporary: true } });
    expect(chatOptionsPatch({ temporary: false }, [{ role: "user" }], { temporary: true })).toEqual({ ok: true, patch: { temporary: undefined } });
  });

  it("sets a reply style of its own, or follows the bot's again with null", () => {
    expect(chatOptionsPatch({ replyStyle: "conversational" }, [], {})).toEqual({ ok: true, patch: { replyStyle: "conversational" } });
    const follow = chatOptionsPatch({ replyStyle: null }, [], {});
    expect(follow.ok && Object.hasOwn(follow.patch, "replyStyle") && follow.patch.replyStyle === undefined).toBe(true);
    expect(chatOptionsPatch({ replyStyle: "terse" }, [], {})).toMatchObject({ ok: false, status: 400 });
    expect(chatOptionsPatch({ temporary: "yes" }, [], {})).toMatchObject({ ok: false, status: 400 });
  });

  it("leaves the patch empty when neither is asked", () => {
    expect(chatOptionsPatch({ title: "x" }, [], {})).toEqual({ ok: true, patch: {} });
  });
});

describe("createTemporaryChats", () => {
  const setup = () => {
    const tasks = new Map([
      ["kept", { threadId: "kept" }],
      ["temp", { threadId: "temp", temporary: true as const }],
      ["temp-busy", { threadId: "temp-busy", temporary: true as const }],
    ]);
    const busy = new Set(["temp-busy"]);
    const removed: string[][] = [];
    const store = {
      bots: [{ id: "atlas" }],
      tasks: () => [...tasks.values()],
      botByThread: (threadId: string) => (tasks.has(threadId) ? { id: "atlas" } : null),
      taskByThread: (_botId: string, threadId: string) => tasks.get(threadId),
    };
    const chats = createTemporaryChats({
      store: store as never,
      busy: (_botId, threadId) => busy.has(threadId),
      remove: (_botId, threadIds) => {
        removed.push(threadIds);
        for (const id of threadIds) tasks.delete(id);
      },
    });
    return { chats, busy, removed };
  };

  it("knows a temporary chat by its thread alone", () => {
    const { chats } = setup();
    expect([chats.is("temp"), chats.is("kept"), chats.is("unknown")]).toEqual([true, false, false]);
  });

  it("deletes an idle temporary chat when the person leaves it, and keeps any other", () => {
    const { chats, removed } = setup();
    expect(chats.left("atlas", "kept")).toBe("kept");
    expect(chats.left("atlas", "temp")).toBe("gone");
    expect(removed).toEqual([["temp"]]);
    expect(chats.left("atlas", "temp")).toBe("kept");
  });

  it("deletes one left while its turn runs once the turn has ended", () => {
    const { chats, busy, removed } = setup();
    expect(chats.left("atlas", "temp-busy")).toBe("after-turn");
    chats.settle();
    expect(removed).toEqual([]);
    busy.delete("temp-busy");
    chats.settle();
    expect(removed).toEqual([["temp-busy"]]);
  });

  it("removes at start every idle temporary chat a closed or crashed app left behind", () => {
    const { chats, busy, removed } = setup();
    busy.clear();
    chats.purge();
    expect(removed).toEqual([["temp", "temp-busy"]]);
  });
});
