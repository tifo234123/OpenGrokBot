import { useEffect, useRef } from "react";

import { api } from "@/state/api";
import { newChatThreadId } from "@/state/new-chat";
import type { AppState, BotAnnouncement } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";

type Open = { botId: string | null; threadId: string | null; temporary: boolean };

export function openConversation(state: Pick<AppState, "selectedId" | "bots" | "newChat">): Open {
  const bot = state.bots.find((candidate) => candidate.id === state.selectedId);
  if (!bot) return { botId: state.selectedId ?? null, threadId: null, temporary: false };
  if (state.newChat?.botId === bot.id) return { botId: bot.id, threadId: newChatThreadId(bot.id), temporary: false };
  return { botId: bot.id, threadId: bot.threadId, temporary: bot.tasks?.find((task) => task.threadId === bot.threadId)?.temporary === true };
}

/** Deletes a temporary chat (History off) as soon as the person opens anything else. The server keeps it until a running
 * turn ends, and removes any one a closed app left behind when it next starts. */
export function TemporaryChatLeave() {
  const open = useStoreSelector(openConversation, sameFields);
  const dispatch = useStoreDispatch();
  const last = useRef(open);
  useEffect(() => {
    const before = last.current;
    last.current = open;
    if (!before.temporary || !before.botId || !before.threadId) return;
    if (before.botId === open.botId && before.threadId === open.threadId) return;
    void api<{ bot?: BotAnnouncement }>(`/api/bots/${before.botId}/tasks/${before.threadId}?left=1`, { method: "DELETE" })
      .then((answer) => { if (answer?.bot) dispatch({ type: "botPatched", bot: answer.bot }); }, () => {});
  }, [open, dispatch]);
  return null;
}
