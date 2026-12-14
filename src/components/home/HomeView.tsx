import { Home, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";

import { myDefaultBot, useViewerEmail, useWelcomingBot } from "@/lib/default-bot";
import { openHomeBotMenu, setHomeOpen, useBotRenameRequest } from "@/lib/home-nav";
import { t } from "@/lib/i18n";
import { isPersonalityCreator } from "@/lib/personality-creator";
import { isPlaceId } from "@/lib/place-chat";
import { MIN_QUERY } from "@/lib/search-hit";
import { partitionSidebarBots, withPrimaryTile } from "@/lib/sidebar-layout";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { useStore, type Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";

import { SearchResults } from "../lazy-views";
import { canAddAgent, NoAgents, noAgentsYet } from "../NoAgents";
import { botRowProps } from "../Sidebar";
import { SidebarPhoneBar } from "../SidebarPhoneBar";
import { SidebarProfileMenu } from "../SidebarProfileMenu";
import { HomeBotGrid, homeGridBots, type HomeNavigate } from "./HomeBotGrid";

const GLASS_CIRCLE = "flex size-11 items-center justify-center rounded-full text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const SURFACE_OVER_HOME = '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [aria-modal="true"]';
const leaveFor: HomeNavigate = (open) => setHomeOpen(false, { also: open, toChat: true });

export interface HomeOrder {
  viewerEmail?: string | null;
  welcoming?: string | null;
  sections?: readonly string[];
}

export function homeViewBots(bots: readonly Bot[], query: string, { viewerEmail, welcoming, sections = [] }: HomeOrder = {}): Bot[] {
  const q = query.trim().toLowerCase();
  const shown = bots.filter((bot) => !bot.hidden && !isPlaceId(bot.id) && !isPersonalityCreator(bot) && (!q || bot.name.toLowerCase().includes(q)));
  const parts = withPrimaryTile(partitionSidebarBots(shown, { viewerEmail, welcoming, searching: Boolean(q) }), myDefaultBot(bots, viewerEmail)?.id);
  const filed = [...parts.sectionChiefs, ...parts.sectionedBots];
  const names = new Set([...sections, ...filed.map((bot) => bot.section ?? "")]);
  return homeGridBots([parts.primary], parts.pinnedBots, parts.unsectionedBots, ...[...names].map((name) => filed.filter((bot) => bot.section === name)));
}

function surfaceOverHome(): boolean {
  return [...document.querySelectorAll(SURFACE_OVER_HOME)].some((surface) => !surface.closest("[inert]"));
}

function useCoversWindow(home: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const view = home.current;
    if (!view?.parentElement) return;
    const covered = [...view.parentElement.children].filter((element) => element !== view && !element.hasAttribute("inert"));
    for (const element of covered) element.setAttribute("inert", "");
    (view.querySelector<HTMLElement>('[data-home-tile][tabindex="0"]') ?? view.querySelector<HTMLElement>("[data-add-agent]") ?? view.querySelector<HTMLElement>("[data-home-close]"))?.focus();
    return () => {
      for (const element of covered) element.removeAttribute("inert");
      if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>("[data-home-open]")?.focus();
    };
  }, [home]);
}

export function HomeView() {
  const { state, dispatch } = useStore();
  const [query, setQuery] = useState("");
  const ownerOrAdmin = useOwnerOrAdmin();
  const viewerEmail = useViewerEmail(), welcoming = useWelcomingBot();
  const place = [state.activeView, state.selectedId, state.pluginsOpen, state.settingsOpen].join("|");
  const overChat = state.activeView === "chat";
  const rename = useBotRenameRequest(true);
  const openedAt = useRef(place);
  const view = useRef<HTMLElement>(null);
  useCoversWindow(view);
  useEffect(() => {
    if (place !== openedAt.current) setHomeOpen(false);
  }, [place]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || query !== "" || surfaceOverHome()) return;
      setHomeOpen(false, { toChat: overChat });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [query, overChat]);
  const bots = homeViewBots(state.bots, query, { viewerEmail, welcoming, sections: state.sections });
  const chief = bots.find((bot) => bot.chiefOfStaff) ?? null;
  const row = (bot: Bot) => botRowProps(state, dispatch, bot, { density: "comfortable", query: "", onMenu: openHomeBotMenu, renameRequest: rename?.botId === bot.id ? rename.nonce : 0 });
  const empty = state.hydrated === true && query === "" && noAgentsYet(state.bots);
  return (
    <section ref={view} data-home="" data-home-view aria-label={t("home.title")} className="absolute inset-0 z-30 flex flex-col bg-app text-ink">
      <div className="mx-auto flex w-full max-w-[560px] items-center justify-between px-5 pt-3">
        <SidebarProfileMenu iconOnly circle />
        <div className="flex items-center gap-2">
          {canAddAgent(ownerOrAdmin, state.config?.team) && (
            <button type="button" data-home-glass aria-label={t("sidebar.newBot")} title={t("sidebar.newBot")} className={GLASS_CIRCLE}
              onClick={() => setHomeOpen(false, { also: () => dispatch({ type: "newBot" }) })}>
              <Plus size={20} aria-hidden="true" />
            </button>
          )}
          <button type="button" data-home-glass data-home-close aria-label={t("common.close")} title={t("common.close")} className={GLASS_CIRCLE}
            onClick={() => setHomeOpen(false, { toChat: overChat })}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={empty ? "mx-auto flex min-h-full w-full max-w-[560px] items-center justify-center" : "mx-auto w-full max-w-[560px]"}>
          {empty ? <NoAgents /> : <HomeBotGrid pad="desk" bots={bots} chiefId={chief?.id ?? null} row={row} navigate={leaveFor} />}
          {query.trim().length >= MIN_QUERY && <div className="px-3"><SearchResults query={query} onLanded={() => { setQuery(""); setHomeOpen(false); }} /></div>}
        </div>
      </div>
      <div className="mx-auto w-full max-w-[560px]">
        <SidebarPhoneBar query={query} onQuery={setQuery} />
      </div>
    </section>
  );
}

export function HomeButton({ className, iconSize = 16 }: { className: string; iconSize?: number }) {
  const fromChat = useStoreSelector((state) => state.activeView === "chat");
  return (
    <button type="button" data-home-open aria-label={t("home.title")} title={t("home.title")} className={className} onClick={() => setHomeOpen(true, { toChat: fromChat })}>
      <Home size={iconSize} aria-hidden="true" />
    </button>
  );
}
