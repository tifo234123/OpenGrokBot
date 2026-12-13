import { mkdtempSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { SensitiveCheck } from "../../shared/sensitive-check.ts";
import { flushDecisionLog } from "../decision-log.ts";
import { OutboundRequestService } from "../outbound-requests.ts";
import { createTrustAnswers, type TrustAnswerDeps } from "./trust-answers.ts";

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await flushDecisionLog(dir);
    rmSync(dir, { recursive: true, force: true });
  }
});

const FLAGGED: SensitiveCheck = {
  findings: [{ kind: "financial", spot: { file: "deck.pptx", slide: 3 }, excerpt: "Revenue $4.2M", removable: true }],
  unchecked: [], capped: [], removable: true, removes: [{ file: "deck.pptx", slide: 3 }],
};

function setup(check: SensitiveCheck) {
  const dataDir = mkdtempSync(join(tmpdir(), "trust-answers-"));
  dirs.push(dataDir);
  const outboundRequests = new OutboundRequestService();
  const held = outboundRequests.open({ botId: "b1", threadId: "t1", tool: "GMAIL_SEND_EMAIL", timeoutMs: 60_000 });
  const card = { id: "m1", role: "bot", kind: "options", card: { title: "Send on your behalf?", requestId: held.requestId, tool: "GMAIL_SEND_EMAIL", outboundRequest: { tool: "GMAIL_SEND_EMAIL", app: "Gmail", calls: [] }, sensitiveCheck: check } };
  const patches: unknown[] = [];
  const store = {
    messagesFor: () => [card],
    bot: () => undefined,
    botByThread: () => ({ id: "b1", name: "Scout" }),
    patchMessage: (_threadId: string, _id: string, patch: unknown) => { patches.push(patch); return null; },
  };
  const trust = createTrustAnswers({
    store: store as unknown as TrustAnswerDeps["store"], dataDir, outboundRequests,
    teamMemoryRequests: { resolve: () => null }, outsideWrites: { resolve: () => null },
  });
  const replies: Array<{ status: number; body: unknown }> = [];
  const res = {
    writeHead(status: number) { replies.push({ status, body: undefined }); return this; },
    end(data: string) { replies.at(-1)!.body = JSON.parse(data); },
  } as unknown as ServerResponse;
  return { trust, held, patches, replies, res };
}

describe("resolveAndSendTrust on a card the content check flagged", () => {
  it("sends without the flagged parts and marks the card so", async () => {
    const { trust, held, patches, replies, res } = setup(FLAGGED);
    expect(trust.resolveAndSendTrust(res, "t1", held.requestId, "allow", true)).toBe(true);
    await expect(held.answer).resolves.toBe("allow-without");
    expect(replies).toEqual([{ status: 200, body: { ok: true, outcome: "allowed-once" } }]);
    expect(patches).toMatchObject([{ card: { answered: "allow", sensitiveCheck: { ...FLAGGED, sent: "without" } } }]);
  });

  it("refuses Send without it on a card that cannot leave anything out, and leaves the send waiting", async () => {
    const { trust, held, patches, replies, res } = setup({ ...FLAGGED, removable: false, removes: [] });
    expect(trust.resolveAndSendTrust(res, "t1", held.requestId, "allow", true)).toBe(true);
    expect(replies).toEqual([{ status: 409, body: { error: "this send has nothing that can be left out" } }]);
    expect(patches).toEqual([]);
    expect(trust.resolveAndSendTrust(res, "t1", held.requestId, "allow")).toBe(true);
    await expect(held.answer).resolves.toBe("allow");
    expect(patches).toMatchObject([{ card: { answered: "allow", sensitiveCheck: { sent: "anyway" } } }]);
  });
});
