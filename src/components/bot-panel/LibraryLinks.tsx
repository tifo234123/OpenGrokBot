import { ListFilter, Search, Star, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { ELEVATED_CONTROL, ELEVATED_HOVER } from "../elevated";
import { SidebarPopoverMenu, type SidebarMenuItem } from "../SidebarPopoverMenu";
import { SourceMark } from "../SourceMark";
import { useStoreSelector } from "@/state/store-select";
import { pruneLinkStars, setLinkStarred, useStarredLinks } from "./library-favourites.local";
import { arrangeLinks, DEFAULT_LINK_VIEW, linkDays, type LibraryLink, type LinkSortBy, type LinkView, type LinkWhen } from "./library-links";
import { CardLabel, ListHeading, panelCardSurfaceCls } from "./rows";

const CAPSULE_BUTTON = "flex h-8 w-10 touch:h-10 touch:w-[46px] items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none";

function viewMenu(view: LinkView, set: (patch: Partial<LinkView>) => void): SidebarMenuItem[] {
  const sorts: Array<[LinkSortBy, string]> = [["date", t("botPanel.library.links.byDate")], ["name", t("botPanel.library.links.byName")]];
  const orders: Array<[boolean, string]> = [[true, t("botPanel.library.links.descending")], [false, t("botPanel.library.links.ascending")]];
  const windows: Array<[LinkWhen, string]> = [
    ["any", t("botPanel.library.links.anyTime")], ["today", t("botPanel.library.links.today")], ["week", t("botPanel.library.links.lastWeek")],
    ["older", t("botPanel.library.links.older")], ["starred", t("botPanel.library.links.starred")],
  ];
  return [
    ...sorts.map(([by, label], index): SidebarMenuItem => ({ key: `by-${by}`, label, checked: view.by === by, keepOpen: true,
      heading: index === 0 ? t("botPanel.library.links.sortBy") : undefined, onSelect: () => set({ by }) })),
    ...orders.map(([descending, label], index): SidebarMenuItem => ({ key: descending ? "descending" : "ascending", label, checked: view.descending === descending, keepOpen: true,
      separatorBefore: index === 0, onSelect: () => set({ descending }) })),
    ...windows.map(([when, label], index): SidebarMenuItem => ({ key: `when-${when}`, label, checked: view.when === when, keepOpen: true,
      separatorBefore: index === 0, heading: index === 0 ? t("botPanel.library.links.filterBy") : undefined, onSelect: () => set({ when }) })),
  ];
}

function LinkRow({ link, starred, onStar, onOpen }: { link: LibraryLink; starred: boolean; onStar: () => void; onOpen: () => void }) {
  return (
    <div data-panel-row="link" className="flex min-h-[68px] items-center gap-1 pe-1.5">
      <button type="button" onClick={onOpen} title={link.title === link.address ? link.url : `${link.title}\n${link.url}`}
        className="flex min-w-0 flex-1 items-center gap-3 py-2.5 ps-3.5 text-start hover:bg-ink/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus">
        <SourceMark host={link.host} className="size-6 rounded-[5px] text-[13px]" />
        <span className="min-w-0 flex-1">
          <span dir="ltr" className="block truncate text-start text-[15px] leading-[22px] text-ink">{link.address}</span>
          <span dir="ltr" className="block truncate text-start text-[13px] leading-[18px] text-ink-secondary">{link.host}</span>
        </span>
      </button>
      <button type="button" data-link-star="" aria-pressed={starred} onClick={onStar}
        aria-label={starred ? t("botPanel.library.links.unstar", { link: link.address }) : t("botPanel.library.links.star", { link: link.address })}
        title={starred ? t("botPanel.library.links.unstarTitle") : t("botPanel.library.links.starTitle")}
        className={cn("flex size-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none",
          starred ? "text-accent-text" : "text-ink-tertiary hover:text-ink")}>
        <Star size={16} aria-hidden="true" fill={starred ? "currentColor" : "none"} />
      </button>
    </div>
  );
}

function usePrunedLinkStars(botId: string): void {
  const bots = useStoreSelector((state) => state.bots);
  useEffect(() => {
    if (bots.length) pruneLinkStars(new Set([botId, ...bots.map((bot) => bot.id)]));
  }, [bots, botId]);
}

export function LibraryLinks({ botId, links, everyBot = false, cap, more, onOpen }: {
  botId: string;
  links: readonly LibraryLink[];
  everyBot?: boolean;
  cap: (items: LibraryLink[]) => LibraryLink[];
  more: (items: readonly LibraryLink[]) => ReactNode;
  onOpen: (link: LibraryLink) => void;
}) {
  usePrunedLinkStars(botId);
  const stars = useStarredLinks(botId);
  const starred = useMemo(() => new Set(stars.map((star) => star.page)), [stars]);
  const [now] = useState(() => Date.now());
  const [view, setView] = useState<LinkView>(DEFAULT_LINK_VIEW);
  const [searching, setSearching] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const set = (patch: Partial<LinkView>) => setView((current) => ({ ...current, ...patch }));
  const arranged = useMemo(() => arrangeLinks(links, view, now, starred), [links, view, now, starred]);
  const shown = cap(arranged);
  const days = linkDays(shown, view.by, now);
  const filtered = view.when !== "any" || view.query.trim() !== "";
  const closeSearch = () => {
    setSearching(false);
    set({ query: "" });
    searchButton.current?.focus();
  };

  return (
    <section data-panel-card="links" className="flex flex-col">
      <ListHeading action={
        <div data-library-tools="" className={cn("flex items-center rounded-full p-0.5", ELEVATED_CONTROL)}>
          <SidebarPopoverMenu items={viewMenu(view, set)} ariaLabel={t("botPanel.library.links.view")} placement="below" align="end" width={232}
            triggerClassName="rounded-full" triggerTitle={t("botPanel.library.links.view")}
            renderTrigger={({ open }) => (
              <span className={cn(CAPSULE_BUTTON, ELEVATED_HOVER, open && "bg-ink/[0.06]", filtered && view.when !== "any" && "text-accent-text")}>
                <ListFilter size={16} aria-hidden="true" />
              </span>
            )} />
          <button ref={searchButton} type="button" data-library-search="" className={cn(CAPSULE_BUTTON, searching && "bg-ink/[0.06]")} aria-pressed={searching}
            aria-label={t("botPanel.library.links.search")} title={t("botPanel.library.links.search")}
            onClick={() => { if (searching) closeSearch(); else { setSearching(true); requestAnimationFrame(() => field.current?.focus()); } }}>
            <Search size={16} aria-hidden="true" />
          </button>
        </div>
      }>{t("botPanel.library.links.title")}</ListHeading>
      {searching && (
        <div className="mb-2 flex h-9 items-center gap-2 rounded-lg bg-inset px-3 ring-1 ring-inset ring-transparent focus-within:ring-focus">
          <Search size={14} aria-hidden="true" className="shrink-0 text-ink-tertiary" />
          <input ref={field} type="search" dir="auto" value={view.query} aria-label={t("botPanel.library.links.search")}
            placeholder={t("botPanel.library.links.searchPlaceholder")} onChange={(event) => set({ query: event.target.value })}
            onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); closeSearch(); } }}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-tertiary [&::-webkit-search-cancel-button]:hidden" />
          {view.query && (
            <button type="button" onClick={() => { set({ query: "" }); field.current?.focus(); }} aria-label={t("botPanel.library.links.clearSearch")}
              className="flex size-6 items-center justify-center rounded-full text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink">
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {days.length === 0 ? (
        <p data-panel-no-match="links" role="status" className="px-3 py-5 text-center text-[13px] leading-[18px] text-ink-tertiary">
          {t("botPanel.library.links.noMatch")}
        </p>
      ) : (
        <div className="flex flex-col">
          {days.map((day, index) => (
            <div key={day.key} data-library-day={day.key}>
              {day.label && <div className={cn(index > 0 && "pt-4")}><CardLabel>{day.label}</CardLabel></div>}
              <div data-panel-card-surface="" className={cn("divide-y divide-ink/[0.05]", panelCardSurfaceCls(false))}>
                {day.links.map((link) => (
                  <LinkRow key={link.page} link={link} starred={starred.has(link.page)} onOpen={() => onOpen(link)}
                    onStar={() => setLinkStarred(botId, link, !starred.has(link.page))} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {more(arranged)}
      <p data-library-links-hint="" className="mx-3.5 mt-2 text-[12px] leading-4 text-ink-tertiary">{t(everyBot ? "botPanel.library.links.hintEveryBot" : "botPanel.library.links.hint")}</p>
    </section>
  );
}
