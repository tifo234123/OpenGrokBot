import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot, Message } from "@/state/store";
import type { SensitiveCheck } from "../../shared/sensitive-check";

const fixture = vi.hoisted(() => ({ dispatch: vi.fn() }));
vi.mock("@/state/store", async (original) => ({
  ...await original<typeof import("@/state/store")>(),
  useStore: () => ({ dispatch: fixture.dispatch }),
}));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => true }));

import { pendingApprovals, PendingApprovalActions, PendingApprovalPanel } from "./PendingApproval";

const bot = { id: "bot-1", name: "Scout", color: "green" } as Bot;
const FLAGGED: SensitiveCheck = {
  findings: [
    { kind: "financial", spot: { file: "deck.pptx", slide: 3 }, excerpt: "Revenue $4.2M", more: 2, removable: true },
    { kind: "card-number", spot: { file: "deck.pptx", slide: 3, region: "notes" }, excerpt: "•••• 1111", removable: true },
    { kind: "credential", spot: { field: "body", paragraph: 3 }, excerpt: "password: Spri••••", removable: true },
  ],
  unchecked: [{ file: "scan.png", reason: "unsupported" }],
  capped: [],
  removable: true,
  removes: [{ field: "body", paragraph: 3 }, { file: "deck.pptx", slide: 3 }],
};
function message(check: SensitiveCheck): Message {
  return {
    id: "approval-1", at: 1, role: "bot", kind: "options",
    card: { title: "Send on your behalf?", subtitle: "GMAIL_SEND_EMAIL\n  recipient_email: ana@agency.example\n  subject: Spring deck", options: ["Allow", "Deny"], tool: "GMAIL_SEND_EMAIL", requestId: "request-1",
      heldCode: "approval.held.sensitive", held: "Check what this sends before it goes.",
      outboundRequest: { tool: "GMAIL_SEND_EMAIL", app: "Gmail", calls: [] }, sensitiveCheck: check },
  };
}
type Node = ReactElement<{ children?: ReactNode; onClick?: () => void }>;
function nodes(value: ReactNode): Node[] {
  if (!isValidElement(value)) return [];
  const node = value as Node;
  return [node, ...Children.toArray(node.props.children).flatMap(nodes)];
}
function buttons(check: SensitiveCheck) {
  const pending = pendingApprovals([message(check)])[0]!;
  return nodes(PendingApprovalActions({ pending, bot, threadId: "thread-1", onCancelTurn: vi.fn() })).filter((node) => node.type === "button");
}
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;/g, "'");

beforeEach(() => fixture.dispatch.mockReset());

describe("a send the content check flagged", () => {
  it("lists each finding with where it is, what was not checked, and what Send without it leaves out", () => {
    const pending = pendingApprovals([message(FLAGGED)])[0]!;
    const html = renderToStaticMarkup(createElement(PendingApprovalPanel, { pending, count: 1, index: 0 }));
    const findings = [...html.matchAll(/<li[^>]*data-sensitive-finding="([^"]+)"[^>]*>(.*?)<\/li>/g)].map((match) => [match[1], text(match[2]!)]);
    expect(findings).toEqual([
      ["financial", "Financial figures · deck.pptx · slide 3Revenue $4.2M and 2 more there"],
      ["card-number", "Card number · deck.pptx · slide 3 · speaker notes•••• 1111"],
      ["credential", "Password or API key · Message · paragraph 3password: Spri••••"],
    ]);
    expect(text(html)).toContain("Couldn’t check scan.png: the check can’t read this kind of file.");
    expect(text(html)).toContain("Send without it leaves out: Message · paragraph 3; deck.pptx · slide 3");
  });

  it("offers Cancel, Send anyway and Send without it, and sends without the flagged parts only from the last", () => {
    const shown = buttons(FLAGGED);
    expect(shown.map((button) => button.props.children)).toEqual(["Cancel turn", "Cancel", "Send anyway", "Send without it"]);
    const sent = (label: string) => {
      fixture.dispatch.mockClear();
      shown.find((button) => button.props.children === label)!.props.onClick!();
      return fixture.dispatch.mock.calls[0]![0];
    };
    expect(sent("Send without it")).toMatchObject({ type: "decideRequest", threadId: "thread-1", requestId: "request-1", behavior: "allow", withoutFlagged: true, always: undefined, alwaysAllow: undefined });
    expect(sent("Send anyway")).toMatchObject({ behavior: "allow", withoutFlagged: undefined });
    expect(sent("Cancel")).toMatchObject({ behavior: "deny", withoutFlagged: undefined });
  });

  it("offers no Send without it when a finding cannot be taken out cleanly", () => {
    const stuck = { ...FLAGGED, removable: false, removes: [], findings: FLAGGED.findings.map((finding) => ({ ...finding, removable: false })) };
    expect(buttons(stuck).map((button) => button.props.children)).toEqual(["Cancel turn", "Cancel", "Send anyway"]);
    const pending = pendingApprovals([message(stuck)])[0]!;
    expect(renderToStaticMarkup(createElement(PendingApprovalPanel, { pending, count: 1, index: 0 }))).not.toContain("leaves out");
  });
});
