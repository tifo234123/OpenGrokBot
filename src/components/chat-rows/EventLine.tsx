import { useState, type ReactNode } from "react";
import { Clock3 } from "lucide-react";
import { BotAvatar } from "../Avatar";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { chatEvent, type ChatEvent } from "@/lib/chat-events";
import { normalizeState } from "@/lib/mascot";
import { api, ApiError, type Bot, type Message } from "@/state/store";
import { appliedChange } from "../ApprovalCard";

const ROUTINE_WORDS = {
  created: "chat.event.createdRoutine",
  updated: "chat.event.updatedRoutine",
  paused: "chat.event.pausedRoutine",
  resumed: "chat.event.resumedRoutine",
  deleted: "chat.event.deletedRoutine",
} as const;

/** One centred line of plain words for something that happened beside the conversation: no pill, no bubble. `onOpen`
 * makes the line a link, with `tip` shown over it on hover and keyboard focus. */
export function EventLine({ kind, words, mark, name, onOpen, label, tip, entering = false, failed = false, trailing }: {
  kind: string;
  words: string;
  mark?: ReactNode;
  name?: string;
  onOpen?: () => void;
  label?: string;
  tip?: string;
  /** The line arrived while the chat was open: it comes in with its message, never on scroll. */
  entering?: boolean;
  failed?: boolean;
  trailing?: ReactNode;
}) {
  const body = (
    <>
      <span>{words}</span>
      {mark && <span aria-hidden="true" className="event-line-mark">{mark}</span>}
      {name && <bdi dir="auto" className="event-line-name">{name}</bdi>}
    </>
  );
  return (
    <div data-event-line={kind} data-failed={failed || undefined} className={cn("event-line", entering && "animate-msg-in")}>
      <span className="event-line-anchor">
        {onOpen ? (
          <button type="button" onClick={onOpen} aria-label={label} className="event-line-link">
            {body}
            {tip && <span role="tooltip" aria-hidden="true" className="event-line-tip">{tip}</span>}
          </button>
        ) : <span className="event-line-body">{body}</span>}
        {trailing}
      </span>
    </div>
  );
}

function BotFace({ bot, name, color }: { bot?: Bot; name: string; color?: string }) {
  return (
    <BotAvatar bot={bot ?? { name, color: (color || "blue") as Bot["color"] }} state={normalizeState(bot?.mascotExpression) ?? "happy"}
      size={16} motion="none" motionKey={0} animated={false} />
  );
}

/** "Messaged <bot>", and "Message from <bot>" once its answer is back; either opens their exchange. */
export function MessagedEventLines({ bot, name, color, answered, onOpen, entering, failed }: {
  bot?: Bot; name: string; color?: string; answered: boolean; onOpen: () => void; entering?: boolean; failed?: boolean;
}) {
  const face = <BotFace bot={bot} name={name} color={color} />;
  const label = t("chat.openConversationWith", { name });
  return (
    <div className="flex w-full flex-col gap-2">
      <EventLine kind="messaged" words={t("chat.event.messaged")} mark={face} name={name} onOpen={onOpen} label={label} tip={name} entering={entering} failed={failed} />
      {answered && <EventLine kind="message-from" words={t("chat.event.messageFrom")} mark={face} name={name} onOpen={onOpen} label={label} tip={name} entering={entering} />}
    </div>
  );
}

/** "Message from <bot>" over another bot's words in this chat. */
export function MessageFromLine({ bot, name, color, entering }: { bot?: Bot; name: string; color?: string; entering?: boolean }) {
  return <EventLine kind="message-from" words={t("chat.event.messageFrom")} mark={<BotFace bot={bot} name={name} color={color} />} name={name} entering={entering} />;
}

/** Simple mode's row for a change card that applied on its own; null keeps the card. Called, not mounted, so a card
 * that stays a card draws exactly as before. */
export function changeEventRow(message: Message, botId: string, threadId: string, openedAt: number): ReactNode {
  const event = chatEvent(message, botId);
  if (!event || !message.card) return null;
  const canUndo = appliedChange(message.card, "")?.canUndo ?? false;
  return <ChangeEventLine event={event} threadId={threadId} requestId={message.card.requestId} canUndo={canUndo} entering={message.at >= openedAt} />;
}

/** A routine or name change the bot made on its own. Undo stays reachable on hover, keyboard focus and touch. */
export function ChangeEventLine({ event, threadId, requestId, canUndo, entering }: {
  event: ChatEvent; threadId: string; requestId?: string; canUndo: boolean; entering?: boolean;
}) {
  const [undoing, setUndoing] = useState(false);
  const [error, setError] = useState<string>();
  const undo = () => {
    if (!requestId || undoing) return;
    setUndoing(true);
    setError(undefined);
    api(`/api/threads/${threadId}/undo`, { method: "POST", body: JSON.stringify({ requestId }) })
      .catch((failure: unknown) => setError(failure instanceof ApiError && failure.body?.code === "changed-since"
        ? t("approval.applied.changedSince")
        : t("approval.applied.undoFailed", { error: failure instanceof Error ? failure.message : String(failure) })))
      .finally(() => setUndoing(false));
  };
  const trailing = canUndo && requestId ? (
    <button type="button" onClick={undo} disabled={undoing} className="event-line-undo">
      {t(undoing ? "approval.applied.undoing" : "approval.applied.undo")}
    </button>
  ) : null;
  return (
    <>
      {event.kind === "routine"
        ? <EventLine kind={`routine-${event.action}`} words={t(ROUTINE_WORDS[event.action])} mark={<Clock3 size={14} />} name={event.name} entering={entering} trailing={trailing} />
        : <EventLine kind="renamed" words={t("chat.event.renamedTo")} name={event.name} entering={entering} trailing={trailing} />}
      {error && <p role="alert" className="text-center text-[12px] leading-4 text-danger">{error}</p>}
    </>
  );
}
