// Conversations with History off. One stays out of the conversation lists, memory, recall and search, and goes once the
// person leaves it: at once when it is idle, after its turn when one is running, and at the next start of the server
// for one a closed or crashed app left behind.
import { REPLY_STYLES, type ReplyStyle } from "../shared/reply-style.ts";
import type { Message, Store, TaskRecord } from "./store.ts";
import { userError, type UserError } from "./user-errors.ts";

export type ChatOptionsPatch = Partial<Pick<TaskRecord, "temporary" | "replyStyle">>;

export type ChatOptionsResult = { ok: true; patch: ChatOptionsPatch } | ({ ok: false; status: 400 | 409 } & Partial<UserError> & { error: string });

/** `temporary` and `replyStyle` of a conversation PATCH. History goes off only before the person's first message, so a
 * conversation already kept is never deleted by a later switch; `replyStyle` null follows the bot again. */
export function chatOptionsPatch(body: Record<string, unknown>, messages: readonly Pick<Message, "role">[], current: Pick<TaskRecord, "temporary">): ChatOptionsResult {
  const patch: ChatOptionsPatch = {};
  if (body.temporary !== undefined) {
    if (typeof body.temporary !== "boolean") return { ok: false, status: 400, error: "temporary must be a boolean" };
    if (body.temporary && !current.temporary && messages.some((message) => message.role === "user")) {
      return { ok: false, status: 409, ...userError("serverError.history.offAfterFirstMessage") };
    }
    patch.temporary = body.temporary ? true : undefined;
  }
  if (body.replyStyle !== undefined) {
    if (body.replyStyle !== null && !REPLY_STYLES.includes(body.replyStyle as ReplyStyle)) {
      return { ok: false, status: 400, error: "replyStyle must be default, conversational, or null to follow the bot" };
    }
    patch.replyStyle = (body.replyStyle ?? undefined) as ReplyStyle | undefined;
  }
  return { ok: true, patch };
}

export interface TemporaryChatsDeps {
  store: Pick<Store, "bots" | "tasks" | "botByThread" | "taskByThread">;
  busy(botId: string, threadId: string): boolean;
  /** Deletes the bot's conversations as the app's own deletion does. */
  remove(botId: string, threadIds: string[]): void;
}

export type LeftOutcome = "gone" | "after-turn" | "kept";

export function createTemporaryChats(deps: TemporaryChatsDeps) {
  const leaving = new Map<string, string>();
  const temporary = (botId: string, threadId: string) => deps.store.taskByThread(botId, threadId)?.temporary === true;
  const remove = (botId: string, threadIds: string[]) => {
    try { deps.remove(botId, threadIds); } catch (error) { console.warn(`temporary chats: could not delete ${threadIds.join(", ")}: ${(error as Error).message}`); }
  };
  return {
    is(threadId: string): boolean {
      const bot = deps.store.botByThread(threadId);
      return Boolean(bot && temporary(bot.id, threadId));
    },
    /** The person left this conversation. */
    left(botId: string, threadId: string): LeftOutcome {
      if (!temporary(botId, threadId)) return "kept";
      if (deps.busy(botId, threadId)) {
        leaving.set(threadId, botId);
        return "after-turn";
      }
      leaving.delete(threadId);
      remove(botId, [threadId]);
      return "gone";
    },
    /** Deletes those left while a turn ran, once it has ended. */
    settle(): void {
      for (const [threadId, botId] of leaving) {
        if (!temporary(botId, threadId)) leaving.delete(threadId);
        else if (!deps.busy(botId, threadId)) {
          leaving.delete(threadId);
          remove(botId, [threadId]);
        }
      }
    },
    /** At start: every temporary conversation a previous run left behind goes. */
    purge(): void {
      for (const bot of deps.store.bots) {
        const threadIds = deps.store.tasks(bot.id).filter((task) => task.temporary && !deps.busy(bot.id, task.threadId)).map((task) => task.threadId);
        if (threadIds.length) remove(bot.id, threadIds);
      }
    },
  };
}

export type TemporaryChats = ReturnType<typeof createTemporaryChats>;
