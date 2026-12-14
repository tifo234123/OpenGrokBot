import type { Bot, Group } from "@/state/store";
import { isPlaceId } from "@/lib/place-chat";
import { rankByName } from "@/lib/palette-rank";

export type PickerAction = "bot" | "group" | "more";
export type PickerRoom = Pick<Group, "id" | "name" | "memberIds">;
export type PickerRow = { kind: "action"; action: PickerAction } | { kind: "bot"; bot: Bot } | { kind: "room"; room: PickerRoom };

/** The dropdown under "To:": the ways to start something new while nobody is picked and it isn't a group yet, then the
 * bots that match `query` and aren't picked, then, while nobody is picked, the group chats that already exist. */
export function pickerRows(bots: readonly Bot[], query: string, picked: readonly string[], opts: { group: boolean; canCreate: boolean; more: boolean; rooms?: readonly PickerRoom[] }): PickerRow[] {
  const choosing = !opts.group && picked.length === 0;
  const actions: PickerAction[] = choosing && !query.trim()
    ? [...(opts.canCreate ? ["bot" as const] : []), "group", ...(opts.more ? ["more" as const] : [])]
    : [];
  const shown = rankByName(bots.filter((bot) => !bot.hidden && !isPlaceId(bot.id) && !picked.includes(bot.id)), query);
  const rooms = choosing ? rankByName(opts.rooms ?? [], query) : [];
  return [
    ...actions.map((action) => ({ kind: "action" as const, action })),
    ...shown.map((bot) => ({ kind: "bot" as const, bot })),
    ...rooms.map((room) => ({ kind: "room" as const, room })),
  ];
}

/** Who Enter opens a chat with: the picked bots, and the highlighted one when something was typed or nobody is picked. */
export function recipients(picked: readonly string[], highlighted: PickerRow | undefined, query: string): string[] {
  const extra = highlighted?.kind === "bot" && (query.trim() !== "" || picked.length === 0) ? [highlighted.bot.id] : [];
  return [...picked, ...extra.filter((id) => !picked.includes(id))];
}

/** A click on a bot adds it as a chip once the chat is becoming a group, and opens its chat otherwise. */
export const clickAdds = (picked: readonly string[], group: boolean): boolean => group || picked.length > 0;
