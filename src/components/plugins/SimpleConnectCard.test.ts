import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Message } from "@/state/store";
import { ConnectorCard } from "../ConnectorCard";
import { connectCardState } from "./SimpleConnectCard";

const view = (connector: Partial<NonNullable<Message["connector"]>>) => renderToStaticMarkup(createElement(ConnectorCard, {
  botId: "atlas",
  threadId: "thread",
  message: {
    id: "m1", role: "bot", kind: "connector", at: 1,
    connector: { slug: "gmail", label: "Gmail", description: "Search, read, draft, and manage email.", status: "required", resumeKey: "resume1", ...connector },
  },
}));

describe("SimpleConnectCard", () => {
  it("moves from Authorize to waiting to Added, and says when the turn stopped", () => {
    expect(connectCardState({ status: "required" })).toBe("authorize");
    expect(connectCardState({ status: "failed" })).toBe("authorize");
    expect(connectCardState({ status: "authorizing" })).toBe("waiting");
    expect(connectCardState({ status: "required", stopped: true })).toBe("stopped");
    expect(connectCardState({ status: "connected", stopped: true })).toBe("added");
  });

  it("asks with the app, its line and an outlined Authorize", () => {
    const html = view({});
    expect(html).toContain('data-connect-card="authorize"');
    expect(html).toContain(">Search, read, draft, and manage email.<");
    expect(html).toMatch(/<button type="button" data-connect-authorize="" class="[^"]*\bconnect-card-authorize\b[^"]*">Authorize<\/button>/);
    expect(html).not.toContain("Connect securely");
  });

  it("offers Try again after a failed sign-in", () => {
    expect(view({ status: "failed" })).toMatch(/data-connect-authorize=""[^>]*>Try again<\/button>/);
  });

  it("waits for the app by name with Reopen beside it", () => {
    const html = view({ status: "authorizing" });
    expect(html).toContain('data-connect-card="waiting"');
    expect(html).toContain("Waiting for Gmail authorization…");
    expect(html).toMatch(/data-connect-reopen=""[^>]*>Reopen<\/button>/);
    expect(html).toContain("animate-[spin_2s_linear_infinite]");
  });

  it("shows Added once connected, with Continue task only while the task is still paused", () => {
    const resumed = view({ status: "connected", resumed: true });
    expect(resumed).toMatch(/data-connect-added=""[^>]*><svg[^>]*lucide-check[^>]*>.*<\/svg>Added<\/span>/);
    expect(resumed).not.toContain("Continue task");
    expect(view({ status: "connected" })).toContain("Continue task");
  });
});
