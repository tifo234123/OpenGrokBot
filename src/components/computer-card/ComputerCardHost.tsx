import { useMemo, useState, type ReactNode } from "react";
import { useComputerTakeover } from "../computer-takeover";
import { handoffEnd, computerBadge, newestHandoff, type ComputerBadge } from "@/lib/handoff";
import { t } from "@/lib/i18n";
import { requestPcControl } from "@/lib/pc-screen";
import { answerSignIn } from "@/lib/sign-in";
import type { Message } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { returnFocusToComposer } from "../AskCard";
import { ComputerCard } from "./ComputerCard";
import { usePcLook } from "./PcHeaderButton";

/** The Computer card's state for this handoff row, or null where the card folds to its settled row. */
export function useComputerBadge(botId: string, threadId: string, message: Message): ComputerBadge | null {
  const held = useStoreSelector((state) => state.computerControl[botId]?.held === true);
  const live = useStoreSelector((state) => {
    const bot = state.bots.find((one) => one.id === botId);
    return Boolean(bot?.busy && bot.threadId === threadId && newestHandoff(bot.messages) === message.id);
  });
  return message.signIn ? computerBadge({ end: handoffEnd(message.signIn), held, turnLive: live }) : null;
}

/** Take over on this computer takes the control lease, so the bot's actions are refused while the person works; I'm done
 * gives it back and answers the step. Elsewhere Take over opens the place's own viewer, as in Advanced mode. */
export function ComputerCardHost({ botId, threadId, message, badge, showScreen, children }: {
  botId: string; threadId: string; message: Message; badge: ComputerBadge; showScreen: boolean; children?: ReactNode;
}) {
  const dispatch = useStoreDispatch();
  const card = message.signIn!;
  const { look } = usePcLook(botId);
  const request = useMemo(() => requestPcControl(botId, threadId), [botId, threadId]);
  const held = badge === "control";
  const takeover = useComputerTakeover({ botId, session: `${threadId}:${message.id}`, held, request: async (action, lease) => {
    const snap = await request(action, lease);
    dispatch({ type: "computerControl", botId, held: snap.held, helpReason: snap.helpReason, help: snap.help });
    return snap;
  }, viewerClose: null });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const takeOver = () => {
    setError(null);
    if (card.place !== "local") {
      dispatch({ type: "openSignIn", botId, messageId: message.id, url: card.url, site: card.site, place: card.place, expand: true, threadId });
      return;
    }
    void takeover.take().catch(() => setError(t("handoff.error")));
  };
  const done = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      if (takeover.here || held) await takeover.handBack();
      await answerSignIn({ botId, threadId, messageId: message.id, place: card.place }, "done", "");
      returnFocusToComposer();
    } catch {
      setError(t("handoff.error"));
    } finally {
      setPending(false);
    }
  };

  return (
    <ComputerCard botId={botId} threadId={threadId} bot={look} place={card.place} instruction={card.instruction ?? ""} badge={badge}
      showScreen={showScreen || badge === "working"} pending={pending} error={error} onTakeOver={takeOver} onDone={() => void done()}>{children}</ComputerCard>
  );
}
