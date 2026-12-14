import { describe, expect, it, vi } from "vitest";
import type { AppTileActions } from "../AppTile";
import type { ToolkitCard } from "../ServiceIcon";
import { appAction, browseSections, manageStatus, runAppAction, type AppRowState } from "./plugins-model";

const row = (over: Partial<AppRowState> = {}): AppRowState => ({
  serviceStatus: undefined, pendingUrl: undefined, busy: false, disabled: false, unavailableReason: null, included: false, phase: "ready", ...over,
});
const card: ToolkitCard = { slug: "gmail", label: "Gmail", blurb: "", logo: null, domain: null };

function model(asksFirst = false) {
  const actions = { connect: vi.fn(), openUrl: vi.fn(), toggleAlias: vi.fn() } as unknown as AppTileActions;
  return { actions, asksFirst: () => asksFirst };
}

describe("plugins-model", () => {
  it("offers Add, Added, included, unavailable or Authenticate from the app's standing", () => {
    expect(appAction(row())).toEqual({ kind: "add" });
    expect(appAction(row({ serviceStatus: { connected: true, accounts: [{ id: "a1", status: "ACTIVE" }] } }))).toEqual({ kind: "added" });
    expect(appAction(row({ included: true }))).toEqual({ kind: "included" });
    expect(appAction(row({ unavailableReason: "Team only" }))).toEqual({ kind: "unavailable", reason: "Team only" });
    const expired = { id: "a2", alias: "work", status: "EXPIRED" };
    expect(appAction(row({ serviceStatus: { connected: false, accounts: [expired] } }))).toEqual({ kind: "authenticate", url: null, account: expired });
    expect(appAction(row({ serviceStatus: { connected: false, status: "FAILED" } }))).toEqual({ kind: "authenticate", url: null, account: null });
  });

  it("reopens a pending sign-in page only while its link is still fresh", () => {
    const pending = { connected: false, pending: true };
    expect(appAction(row({ serviceStatus: pending, pendingUrl: { url: "https://auth.example.test/flow", createdAt: Date.now() } })))
      .toEqual({ kind: "authenticate", url: "https://auth.example.test/flow", account: null });
    expect(appAction(row({ serviceStatus: pending, pendingUrl: { url: "https://auth.example.test/flow", createdAt: Date.now() - 11 * 60_000 } })))
      .toEqual({ kind: "authenticate", url: null, account: null });
  });

  it("names an installed app Connected, Error only for a failed connection, and Authenticate otherwise", () => {
    expect(manageStatus({ connected: true, accounts: [{ id: "a", status: "ACTIVE" }] })).toBe("connected");
    expect(manageStatus({ connected: false, status: "FAILED" })).toBe("error");
    expect(manageStatus({ connected: false, accounts: [{ id: "a", status: "failed" }] })).toBe("error");
    expect(manageStatus({ connected: false, accounts: [{ id: "a", status: "EXPIRED" }] })).toBe("authenticate");
    expect(manageStatus(undefined)).toBe("authenticate");
  });

  it("runs Add through connect, or opens the app's page when it asks for an account label first", () => {
    const plain = model();
    expect(runAppAction(card, row(), plain)).toBe(false);
    expect(plain.actions.connect).toHaveBeenCalledWith("gmail");
    const labelled = model(true);
    expect(runAppAction(card, row(), labelled)).toBe(true);
    expect(labelled.actions.toggleAlias).toHaveBeenCalledWith("gmail");
    expect(labelled.actions.connect).not.toHaveBeenCalled();
  });

  it("reconnects the expired account by its label, and opens an added app's page", () => {
    const m = model();
    const expired = { id: "a2", alias: "work", status: "EXPIRED" };
    expect(runAppAction(card, row({ serviceStatus: { connected: false, accounts: [expired] } }), m)).toBe(false);
    expect(m.actions.connect).toHaveBeenCalledWith("gmail", "work", expired);
    expect(runAppAction(card, row({ serviceStatus: { connected: true } }), m)).toBe(true);
    expect(runAppAction(card, row({ included: true }), m)).toBe(false);
  });

  it("lists an app Suggested shows only there, and drops a category it empties", () => {
    const app = (slug: string): ToolkitCard => ({ ...card, slug, label: slug });
    const suggested = { id: "suggested", title: "Suggested", cards: [app("zoom"), app("airtable")] };
    const sections = browseSections(suggested, [
      { id: "productivity", title: "Productivity", cards: [app("notion"), app("airtable")] },
      { id: "video", title: "Video", cards: [app("zoom")] },
    ]);
    expect(sections.map((section) => [section.id, section.cards.map((one) => one.slug)])).toEqual([
      ["suggested", ["zoom", "airtable"]],
      ["productivity", ["notion"]],
    ]);
    expect(browseSections(null, [{ id: "video", title: "Video", cards: [app("zoom")] }]).map((section) => section.id)).toEqual(["video"]);
  });
});
