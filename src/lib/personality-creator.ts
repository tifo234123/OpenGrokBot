import { isPersonalityCreator } from "../../shared/personality-creator";
import { restoreComposerDraft } from "./drafts";
import type { Action, Bot } from "@/state/store";
import { openBot } from "@/state/thread-navigation";

export { isPersonalityCreator };

/** The bot the chat shows when none is chosen: the person's own first agent, never the Personality Creator, so an install
 * with no agent of its own still opens on Add agent. */
export function firstAgent<T extends { id: string }>(bots: readonly T[]): T | undefined {
  return bots.find((bot) => !isPersonalityCreator(bot));
}

/** Opens the Personality Creator's chat with `text` waiting in its composer, for the person to send or change first.
 * False when this place has no Personality Creator. */
export function askPersonalityCreator(dispatch: (action: Action) => void, bots: readonly Bot[], text: string, showThreads: boolean): boolean {
  const creator = bots.find(isPersonalityCreator);
  if (!creator) return false;
  for (const threadId of new Set([creator.threadId, creator.mainThreadId ?? creator.threadId])) {
    restoreComposerDraft(`bot:${creator.id}:${threadId}`, { text, attachments: [] });
  }
  openBot(dispatch, creator, showThreads);
  return true;
}
