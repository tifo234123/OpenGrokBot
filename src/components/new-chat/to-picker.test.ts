import { describe, expect, it } from "vitest";
import type { Bot } from "@/state/store";
import { clickAdds, pickerRows, recipients } from "./to-picker";

const bot = (id: string, name: string, extra: Partial<Bot> = {}) => ({ id, name, ...extra }) as Bot;
const bots = [bot("ada", "Ada"), bot("quill", "Quill"), bot("hidden", "Hidden", { hidden: true }), bot("aria", "Aria")];
const shown = (rows: ReturnType<typeof pickerRows>) => rows.map((row) => (row.kind === "action" ? `+${row.action}` : row.kind === "room" ? `#${row.room.id}` : row.bot.id));

describe("the To: picker's rows", () => {
  it("leads with Create new bot, Create group chat and More… while nobody is picked, then every visible bot", () => {
    expect(shown(pickerRows(bots, "", [], { group: false, canCreate: true, more: true }))).toEqual(["+bot", "+group", "+more", "ada", "quill", "aria"]);
    expect(shown(pickerRows(bots, "", [], { group: false, canCreate: false, more: false }))).toEqual(["+group", "ada", "quill", "aria"]);
  });

  it("drops the actions once a name is typed, a bot is picked or it is a group, and never lists a picked bot", () => {
    expect(shown(pickerRows(bots, "a", [], { group: false, canCreate: true, more: true }))).toEqual(["ada", "aria"]);
    expect(shown(pickerRows(bots, "", ["ada"], { group: false, canCreate: true, more: true }))).toEqual(["quill", "aria"]);
    expect(shown(pickerRows(bots, "", [], { group: true, canCreate: true, more: true }))).toEqual(["ada", "quill", "aria"]);
  });

  it("offers the group chats that exist after the bots, while nobody is picked, matching a typed name", () => {
    const rooms = [{ id: "crew", name: "Launch crew", memberIds: ["ada", "quill"] }, { id: "ops", name: "Ops", memberIds: ["aria"] }];
    expect(shown(pickerRows(bots, "", [], { group: false, canCreate: false, more: false, rooms }))).toEqual(["+group", "ada", "quill", "aria", "#crew", "#ops"]);
    expect(shown(pickerRows(bots, "la", [], { group: false, canCreate: false, more: false, rooms }))).toEqual(["#crew"]);
    expect(shown(pickerRows(bots, "", ["ada"], { group: false, canCreate: false, more: false, rooms }))).toEqual(["quill", "aria"]);
    expect(shown(pickerRows(bots, "", [], { group: true, canCreate: false, more: false, rooms }))).toEqual(["ada", "quill", "aria"]);
  });
});

describe("who Enter opens a chat with", () => {
  const ada = { kind: "bot" as const, bot: bots[0]! };
  it("the highlighted bot alone, or the picked ones plus the highlighted one a typed name found", () => {
    expect(recipients([], ada, "")).toEqual(["ada"]);
    expect(recipients(["quill"], ada, "")).toEqual(["quill"]);
    expect(recipients(["quill"], ada, "ad")).toEqual(["quill", "ada"]);
    expect(recipients(["ada"], ada, "ad")).toEqual(["ada"]);
    expect(recipients([], { kind: "action", action: "group" }, "")).toEqual([]);
  });

  it("a click adds a chip once it is becoming a group, and opens the chat otherwise", () => {
    expect([clickAdds([], false), clickAdds(["ada"], false), clickAdds([], true)]).toEqual([false, true, true]);
  });
});
