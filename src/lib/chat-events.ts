import type { WireMessage as Message } from "../../shared/wire.ts";

export type RoutineEventAction = "created" | "updated" | "paused" | "resumed" | "deleted";

/** A change a bot made that Simple mode's chat states in one centred line instead of a receipt. */
export type ChatEvent =
  | { kind: "routine"; action: RoutineEventAction; name: string }
  | { kind: "renamed"; name: string };

const ROUTINE_ACTION = { create: "created", update: "updated", pause: "paused", resume: "resumed", delete: "deleted" } as const;

/** Null where the row keeps its own card: a change still waiting, refused or undone, a run started by hand, or one
 * with no name to show. */
export function chatEvent(message: Pick<Message, "kind" | "card">, botId: string): ChatEvent | null {
  const card = message.card;
  if (message.kind !== "options" || !card || card.answered !== "allow" || card.undone === true) return null;
  const routine = card.routineRequest;
  if (routine) {
    const operation = routine.operation;
    if (operation.action === "run_now") return null;
    const name = (routine.undo?.name ?? (operation.action === "create" ? operation.routine.name
      : operation.action === "update" ? operation.changes.name ?? "" : "")).trim();
    return name ? { kind: "routine", action: ROUTINE_ACTION[operation.action], name } : null;
  }
  const profile = card.profileRequest;
  if (!profile || profile.targetBotId !== botId) return null;
  const changed = Object.entries(profile.changes).filter(([, value]) => value !== undefined).map(([field]) => field);
  const name = profile.changes.name?.trim();
  return name && changed.length === 1 ? { kind: "renamed", name } : null;
}

export type HandoffSide = "messaged" | "message-from";

/** A hand-off writes one row when the ask goes out and another when the reply comes back; each row states only its own
 * side, so one exchange never reads twice. */
export const handoffSide = (message: Pick<Message, "roomRequest">): HandoffSide =>
  message.roomRequest?.phase === "result" ? "message-from" : "messaged";
