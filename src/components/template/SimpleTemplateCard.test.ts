// @vitest-environment happy-dom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { TemplateCard } from "../../../shared/share-card";
import type { Message } from "@/state/store";

vi.mock("@/state/store", async () => {
  const { createContext } = await import("react");
  return { StoreContext: createContext(null), useStore: () => ({ state: {}, dispatch: vi.fn() }), api: vi.fn(async () => ({ ok: true })) };
});
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => null }));
vi.mock("@/state/store-select", () => ({ useStoreDispatch: () => vi.fn(), useStoreSelector: <T,>(select: (state: never) => T) => select({} as never) }));
vi.mock("@/lib/session", () => ({ readSessionState: async () => ({ kind: "loopback" }), profileForSession: () => undefined }));
vi.mock("@/lib/interface-mode", async (original) => ({ ...(await original<typeof import("@/lib/interface-mode")>()), useAdvancedMode: () => false }));
const { TemplateChatCard } = await import("../TemplateCard");
const { templateBadge } = await import("./SimpleTemplateCard");
const { detailsPlacement } = await import("./TemplateDetails");

const draft: TemplateCard = {
  id: "tpl1", scope: "bot", name: "Quill", tagline: "Writes outreach that sounds like you.",
  avatars: [{ key: "quill", name: "Quill", color: "purple" }],
  counts: { bots: 1, skills: 3, routines: 2, apps: 1 }, redacted: 0, skipped: [], status: "draft",
};
const markup = (card: TemplateCard) => {
  const message: Message = { id: "m1", at: 1, role: "bot", kind: "text", text: "fallback", template: card };
  return renderToStaticMarkup(createElement(TemplateChatCard, { message, botId: "quill", threadId: "t1" }));
};
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("Simple mode's template card", () => {
  it("reads a draft as Unpublished and a removed one as Deleted", () => {
    expect(["draft", "publishing", "published", "failed", "gone"].map((status) => templateBadge(status as TemplateCard["status"])))
      .toEqual(["unpublished", "publishing", "published", "failed", "deleted"]);
  });

  it("shows the name, Unpublished, the tagline, Publish and View details on a 290px card", () => {
    const html = markup(draft);
    expect(html).toContain("w-[290px]");
    expect(html).toContain('data-template-badge="unpublished"');
    expect(html).toContain('title="Publish this template"');
    const text = words(html);
    for (const part of ["Quill", "Unpublished", "Writes outreach that sounds like you.", "Publish", "View details"]) expect(text).toContain(part);
    expect(text).not.toContain("Copy link");
  });

  it("spins Publishing while it publishes, and offers Copy link once Published", () => {
    expect(markup({ ...draft, status: "publishing" })).toContain("template-card-spin");
    expect(words(markup({ ...draft, status: "publishing" }))).toContain("Publishing");
    const published = markup({ ...draft, status: "published", link: "https://example.test/t/tpl1" });
    expect(published).toContain('data-template-badge="published"');
    expect(words(published)).toContain("Copy link");
  });
});

describe("the details popover's place", () => {
  const viewport = { width: 1200, height: 800 };
  it("opens below its button, or above where below would leave the window", () => {
    expect(detailsPlacement({ left: 100, right: 240, top: 300, bottom: 336 }, 400, viewport)).toEqual({ left: 100, top: 344 });
    expect(detailsPlacement({ left: 100, right: 240, top: 600, bottom: 636 }, 400, viewport)).toEqual({ left: 100, top: 192 });
  });
  it("stays 12px inside the window, and lines up with the button's end in a right-to-left layout", () => {
    expect(detailsPlacement({ left: 1100, right: 1180, top: 100, bottom: 136 }, 300, viewport).left).toBe(848);
    expect(detailsPlacement({ left: 400, right: 540, top: 100, bottom: 136 }, 300, viewport, true).left).toBe(200);
  });
  it("sits beside its card, level with the card's top, where the window has room, so the reply under the card stays clear", () => {
    const card = { left: 100, right: 390, top: 420, bottom: 680 };
    const button = { left: 245, right: 384, top: 616, bottom: 648 };
    expect(detailsPlacement(button, 300, viewport, false, card)).toEqual({ left: 398, top: 420 });
    expect(detailsPlacement(button, 500, viewport, false, card)).toEqual({ left: 398, top: 288 });
    expect(detailsPlacement({ ...button, left: 845, right: 984 }, 300, viewport, true, { ...card, left: 700, right: 990 })).toEqual({ left: 352, top: 420 });
    expect(detailsPlacement(button, 300, { width: 700, height: 800 }, false, card)).toEqual({ left: 245, top: 308 });
  });
});
