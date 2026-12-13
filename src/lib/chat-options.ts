import type { ReplyStyle } from "../../shared/reply-style";
import { isNewChatThread, type NewChat } from "@/state/new-chat";
import type { Bot, TaskUpdatePatch } from "@/state/store";

export interface ChatOptions {
  temporary: boolean;
  /** This chat's own reply style; undefined follows the bot's. */
  replyStyle?: ReplyStyle;
  /** History may go off only before the person's first message. */
  canTurnHistoryOff: boolean;
}

/** A blank chat has no conversation yet: its choices wait in `held` until its first send makes one. */
function heldOptions(open: NewChat | null | undefined, bot: Bot): Pick<TaskUpdatePatch, "temporary" | "replyStyle"> {
  const options: Pick<TaskUpdatePatch, "temporary" | "replyStyle"> = {};
  if (open?.botId !== bot.id) return options;
  for (const held of open.held) {
    if (held.type !== "updateTask") continue;
    if (held.patch.temporary !== undefined) options.temporary = held.patch.temporary;
    if (held.patch.replyStyle !== undefined) options.replyStyle = held.patch.replyStyle;
  }
  return options;
}

export function chatOptions(bot: Bot, newChat?: NewChat | null): ChatOptions {
  if (isNewChatThread(bot.threadId)) {
    const held = heldOptions(newChat, bot);
    return { temporary: held.temporary === true, replyStyle: held.replyStyle ?? undefined, canTurnHistoryOff: true };
  }
  const task = bot.tasks?.find((candidate) => candidate.threadId === bot.threadId);
  return {
    temporary: task?.temporary === true,
    replyStyle: task?.replyStyle,
    canTurnHistoryOff: !bot.hasMore && !bot.messages.some((message) => message.role === "user"),
  };
}

/** The reply style the open chat runs on: its own, else its bot's. */
export function threadReplyStyle(bot: Pick<Bot, "threadId" | "tasks" | "replyStyle">): ReplyStyle | undefined {
  return bot.tasks?.find((task) => task.threadId === bot.threadId)?.replyStyle ?? bot.replyStyle;
}
