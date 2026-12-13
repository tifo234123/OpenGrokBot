import type { ServerResponse } from "node:http";

import { appendDecision } from "../decision-log.ts";
import { json } from "../harness/http.ts";
import type { OutboundRequestService } from "../outbound-requests.ts";
import type { Store } from "../store.ts";

/** A proposal a person answers on a card, settled by its own service. */
interface Remembered {
  resolve(threadId: string, requestId: string, behavior: string): { ok: true; outcome: string; alreadySettled?: true } | null;
}

export interface TrustAnswerDeps {
  store: Pick<Store, "messagesFor" | "bot" | "botByThread" | "patchMessage">;
  dataDir: string;
  teamMemoryRequests: Remembered;
  outsideWrites: Remembered;
  outboundRequests: OutboundRequestService;
}

/** The person's answer to a team-memory, outside-write or "Send on your behalf?" card. */
export function createTrustAnswers(deps: TrustAnswerDeps) {
  const { store, teamMemoryRequests, outsideWrites, outboundRequests } = deps;
  const DATA_DIR = deps.dataDir;

  /** `without`: send it without what the content check flagged, which only a card offering that may ask for. */
  function resolveAndSendTrust(res: ServerResponse, threadId: string, requestId: string, behavior: "allow" | "deny" | "answer", without = false): boolean {
    const remembered = teamMemoryRequests.resolve(threadId, requestId, behavior) ?? outsideWrites.resolve(threadId, requestId, behavior);
    if (remembered) {
      json(res, 200, remembered);
      return true;
    }
    const outboundCard = store.messagesFor(threadId).find(
      (message) => message.card?.requestId === requestId && message.card.outboundRequest,
    );
    if (outboundCard?.card?.outboundRequest) {
      const outboundBot = outboundCard.from?.botId ? store.bot(outboundCard.from.botId) : store.botByThread(threadId);
      if (without && behavior === "allow" && !outboundCard.card.sensitiveCheck?.removable) {
        json(res, 409, { error: "this send has nothing that can be left out" });
        return true;
      }
      const result = outboundRequests.resolve({ threadId, requestId, behavior, without: without && behavior === "allow" });
      if (!result.claimed) {
        if (!outboundCard.card.answered) {
          store.patchMessage(threadId, outboundCard.id, { card: { ...outboundCard.card, answered: "unavailable", dismissed: true } });
        }
        json(res, 200, { ok: true, outcome: "unavailable" });
        return true;
      }
      if (result.state === "already_settled") {
        json(res, 200, { ok: true, outcome: result.behavior === "allow" || result.behavior === "allow-without" ? "allowed-once" : "rejected", alreadySettled: true });
        return true;
      }
      const check = outboundCard.card.sensitiveCheck;
      store.patchMessage(threadId, outboundCard.id, {
        card: {
          ...outboundCard.card,
          answered: result.state === "denied" ? "deny" : "allow",
          ...(check && result.state !== "denied" ? { sensitiveCheck: { ...check, sent: result.state === "allowed-without" ? "without" as const : "anyway" as const } } : {}),
        },
      });
      appendDecision(DATA_DIR, {
        threadId, requestId, botId: outboundBot?.id, botName: outboundBot?.name,
        tool: outboundCard.card.tool, summary: outboundCard.card.subtitle,
        decision: result.state === "denied" ? "user-denied" : "user-approved", source: "user",
      });
      json(res, 200, { ok: true, outcome: result.state === "denied" ? "rejected" : "allowed-once" });
      return true;
    }
    return false;
  }

  return { resolveAndSendTrust };
}
