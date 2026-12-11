import { Search, X } from "lucide-react";

import { t } from "@/lib/i18n";

/** Keyboard focus on a Simple row or tile: the focus ring drawn inside its edge. */
export const SIMPLE_ROW_FOCUS = "focus-visible:outline-2 focus-visible:-outline-offset-2! focus-visible:outline-focus";

const SIMPLE_TOP = "relative flex size-9 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-ink/[0.06] hover:text-ink active:bg-ink/[0.08] motion-reduce:transition-none";
const SIMPLE_TOP_FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
/** Simple's sidebar icons, top and foot alike: a plain grey icon with a round hover. */
export const SIMPLE_TOP_BUTTON = `${SIMPLE_TOP} aria-expanded:bg-ink/[0.06] aria-expanded:text-ink ${SIMPLE_TOP_FOCUS}`;
/** The same icon for the button of the window's rail, which is shown most of the time: its aria-expanded never wears the
 * tint of an open menu. */
export const SIMPLE_TOP_TOGGLE = `${SIMPLE_TOP} ${SIMPLE_TOP_FOCUS}`;

/** Whether Simple's sidebar opens on its framed window's corner (the rail's button, Inbox, Search and New) instead of a top
 * row: not on the phone's list, nor while the sidebar shows only avatars. */
export function sidebarCorner({ framed, advanced, phone, icons }: { framed: boolean; advanced: boolean; phone: boolean; icons: boolean }): boolean {
  return framed && !advanced && !phone && !icons;
}

/** The rail's button, Inbox, Search and New in the top corner of Simple's sidebar in a framed window: plain icons, each its
 * own button. */
export const SIMPLE_CORNER_BUTTON = `flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-ink/[0.06] hover:text-ink active:bg-ink/[0.08] motion-reduce:transition-none aria-expanded:bg-ink/[0.06] aria-expanded:text-ink ${SIMPLE_TOP_FOCUS}`;

/** The round control at either end of the phone bot list's top row. */
export const PHONE_TOP_BUTTON = "flex size-10 shrink-0 items-center justify-center rounded-full border border-hairline bg-card text-ink hover:bg-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

export const SIMPLE_RAIL_BUTTON = "flex size-9 shrink-0 items-center justify-center rounded-xl text-ink-secondary hover:bg-raised/60 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Search in the top row of the sidebar that shows only avatars: it opens the command palette. */
export function SidebarIconsSearch({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={t("sidebar.searchAria")} title={t("sidebar.searchAria")}
      className="flex size-[46px] shrink-0 items-center justify-center rounded-xl text-ink-secondary hover:bg-raised hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
      <Search size={20} />
    </button>
  );
}

/** Simple's always-open search: one wide field under the top row, the way a messaging app's list starts. */
export function SidebarSearchField({ query, onQuery, autoFocus = false }: { query: string; onQuery: (query: string) => void; autoFocus?: boolean }) {
  return (
    <div data-sidebar-search-field className="px-3 pb-2 pt-0.5">
      <div className="flex h-9 items-center gap-2 rounded-xl border border-hairline bg-inset px-3 text-ink-tertiary focus-within:border-focus focus-within:text-ink-secondary">
        <Search size={16} aria-hidden="true" className="shrink-0" />
        <input
          autoFocus={autoFocus}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || query === "") return;
            event.preventDefault();
            onQuery("");
          }}
          placeholder={t("sidebar.search")}
          aria-label={t("sidebar.searchAria")}
          className="min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-tertiary focus:outline-none"
        />
        {query !== "" && (
          <button
            type="button"
            onClick={() => onQuery("")}
            aria-label={t("sidebar.searchClose")}
            title={t("sidebar.searchClose")}
            className="flex size-6 shrink-0 items-center justify-center rounded-full text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
