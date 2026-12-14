// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { Bot } from "@/state/store";

// Advanced mode's fold-out settings list Library too, with what the bot made, as Simple mode's panel does.
const mode = vi.hoisted(() => ({ advanced: true }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => mode.advanced, setAdvancedMode: () => {} }));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => false }));
vi.mock("./bot-settings/useSlackManagement", () => ({ useSlackManagementUrl: () => null }));
vi.mock("./bot-settings/useBotSettingsDerived", () => ({ useBotSettingsDerived: () => ({}) }));
const fixture = vi.hoisted(() => ({ dispatch: vi.fn() }));
vi.mock("@/state/store", async (importOriginal) => {
  const store = await importOriginal<typeof import("@/state/store")>();
  const state = { ...store.initialState, botSettingsSection: "library", botSettingsExpandAccordion: true };
  return { ...store, useStore: () => ({ state, dispatch: fixture.dispatch, flushBotPatches: vi.fn() }) };
});
import { BotSettingsDialog } from "./BotSettingsDialog";
import { DesktopCapabilitiesProvider } from "./DesktopCapabilities";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bot = { id: "bot-1", name: "Maily", threadId: "bot-1-main", messages: [], tasks: [] } as never as Bot;
const dialog = () => createElement(DesktopCapabilitiesProvider, null, createElement(BotSettingsDialog, { bot }));

describe("Advanced bot settings", () => {
  it("has a Library section that shows the bot's library when open", () => {
    const markup = renderToStaticMarkup(dialog());
    expect(markup).toContain('data-bot-settings-section="library"');
    expect(markup).toContain('data-panel-tabpanel="library"');
  });

  it("keeps memory, skills and the folder in their own sections, not as rows in Library, and their headers open them", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(dialog()));
    expect(host.querySelector('[data-bot-settings-section="library"] [data-panel-page]')).toBeNull();
    for (const section of ["memory", "skills", "access"]) {
      fixture.dispatch.mockClear();
      await act(async () => host.querySelector<HTMLButtonElement>(`[data-bot-settings-section="${section}"] > button`)!.click());
      expect(fixture.dispatch).toHaveBeenCalledWith({ type: "toggleSettings", open: true, section });
    }
    await act(async () => root.unmount());
    host.remove();
  });

  it("lists the web pages the conversation's replies used under their day in Simple mode only, each with a star kept on this device", async () => {
    localStorage.clear();
    const now = Date.now();
    const linked = { ...bot, title: "", messages: [
      { id: "m1", role: "user", kind: "text", text: "Research the bicycle", at: now - 60_000 },
      { id: "m2", role: "bot", kind: "text", text: ["**Sources:**", "- [History of the bicycle](https://en.wikipedia.org/wiki/History_of_the_bicycle)", "- [Bicycle](https://www.britannica.com/technology/bicycle)"].join("\n"), at: now },
    ] } as never as Bot;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const shown = createElement(DesktopCapabilitiesProvider, null, createElement(BotSettingsDialog, { bot: linked }));
    await act(async () => root.render(shown));
    expect(host.querySelector('[data-panel-card="links"]')).toBeNull();
    mode.advanced = false;
    await act(async () => root.render(createElement(DesktopCapabilitiesProvider, null, createElement(BotSettingsDialog, { bot: linked }))));
    const links = host.querySelector('[data-panel-card="links"]')!;
    expect(links.textContent).toContain("Today");
    expect([...links.querySelectorAll('[data-panel-row="link"]')].map((row) => row.querySelector("button > span:last-child")!.textContent)).toEqual([
      "en.wikipedia.org/wiki/History_of_the_bicycleen.wikipedia.org",
      "britannica.com/technology/bicyclewww.britannica.com",
    ]);
    expect(links.querySelector("[data-library-links-hint]")!.textContent).toBe("From this conversation, plus the links you starred. Stars are saved on this device only.");
    expect(links.querySelector("img")).toBeNull();
    const star = links.querySelector<HTMLButtonElement>("[data-link-star]")!;
    await act(async () => star.click());
    expect(star.getAttribute("aria-pressed")).toBe("true");
    const stored = JSON.parse(localStorage.getItem("omb-library-favourites")!) as Record<string, Array<{ page: string; title: string }>>;
    expect(Object.keys(stored)).toEqual(["bot-1"]);
    expect(stored["bot-1"]!.map(({ page, title }) => ({ page, title }))).toEqual([{ page: "https://en.wikipedia.org/wiki/History_of_the_bicycle", title: "History of the bicycle" }]);
    mode.advanced = true;
    await act(async () => root.unmount());
    host.remove();
  });
});
