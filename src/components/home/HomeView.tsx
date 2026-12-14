import { Home, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { openHomeBotMenu, setHomeOpen, useBotRenameRequest } from "@/lib/home-nav";
import { t } from "@/lib/i18n";
import { isPersonalityCreator } from "@/lib/personality-creator";
import { isPlaceId } from "@/lib/place-chat";
import { MIN_QUERY } from "@/lib/search-hit";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { useStore, type Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";

import { SearchResults } from "../lazy-views";
import { canAddAgent } from "../NoAgents";
import { botRowProps } from "../Sidebar";
import { SidebarPhoneBar } from "../SidebarPhoneBar";
import { SidebarProfileMenu } from "../SidebarProfileMenu";
import { HomeBotGrid, type HomeNavigate } from "./HomeBotGrid";

const GLASS_CIRCLE = "flex size-11 items-center justify-center rounded-full text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const leaveFor: HomeNavigate = (open) => setHomeOpen(false, { also: open, toChat: true });

/** Bots in Home's order: the Chief of Staff first, then as the list keeps them. */
export function homeViewBots(bots: readonly Bot[], query: string): Bot[] {
  const q = query.trim().toLowerCase();
  const shown = bots.filter((bot) => !bot.hidden && !isPlaceId(bot.id) && !isPersonalityCreator(bot) && (!q || bot.name.toLowerCase().includes(q)));
  return [...shown.filter((bot) => bot.chiefOfStaff), ...shown.filter((bot) => !bot.chiefOfStaff)];
}

export function HomeView() {
  const { state, dispatch } = useStore();
  const [query, setQuery] = useState("");
  const ownerOrAdmin = useOwnerOrAdmin();
  const place = [state.activeView, state.selectedId, state.pluginsOpen, state.settingsOpen].join("|");
  const overChat = state.activeView === "chat";
  const rename = useBotRenameRequest(true);
  const openedAt = useRef(place);
  useEffect(() => {
    if (place !== openedAt.current) setHomeOpen(false);
  }, [place]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && query === "") setHomeOpen(false, { toChat: overChat });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [query, overChat]);
  const bots = homeViewBots(state.bots, query);
  const chief = bots.find((bot) => bot.chiefOfStaff) ?? null;
  const row = (bot: Bot) => botRowProps(state, dispatch, bot, { density: "comfortable", query: "", onMenu: openHomeBotMenu, renameRequest: rename?.botId === bot.id ? rename.nonce : 0 });
  return (
    <section data-home="" data-home-view aria-label={t("home.title")} className="absolute inset-0 z-30 flex flex-col bg-app text-ink">
      <div className="mx-auto flex w-full max-w-[560px] items-center justify-between px-5 pt-3">
        <SidebarProfileMenu iconOnly circle />
        {canAddAgent(ownerOrAdmin, state.config?.team) && (
          <button type="button" data-home-glass aria-label={t("sidebar.newBot")} title={t("sidebar.newBot")} className={GLASS_CIRCLE}
            onClick={() => setHomeOpen(false, { also: () => dispatch({ type: "newBot" }) })}>
            <Plus size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[560px]">
          <HomeBotGrid bots={bots} chiefId={chief?.id ?? null} row={row} navigate={leaveFor} />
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
