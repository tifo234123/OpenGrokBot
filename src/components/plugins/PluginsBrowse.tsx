import { useRef, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { appCategoryLabel, connectorDescription } from "@/lib/app-catalog";
import { SidebarPopoverMenu } from "../SidebarPopoverMenu";
import type { ToolkitCard } from "../ServiceIcon";
import { AddedMark, AppIcon, AppRow, BusyPill } from "./AppRow";
import { ViewBody } from "./CollapsingHeader";
import { appAction, runAppAction, type PluginsModel } from "./plugins-model";

export function AppActionPill({ card, model, onOpen }: { card: ToolkitCard; model: PluginsModel; onOpen: () => void }) {
  const state = model.row(card);
  if (state.busy) return <BusyPill />;
  const action = appAction(state);
  if (action.kind === "added") return <AddedMark />;
  const label = action.kind === "authenticate" ? t("apps.simple.authenticate")
    : action.kind === "included" ? t("connectors.action.included")
      : action.kind === "unavailable" ? t("connectors.selfHostOnly") : t("apps.simple.add");
  return (
    <button
      type="button"
      data-apps-action={action.kind}
      disabled={state.disabled || action.kind === "included" || action.kind === "unavailable"}
      title={action.kind === "unavailable" ? action.reason : undefined}
      aria-label={`${label} ${card.label}`}
      onClick={() => { if (runAppAction(card, state, model)) onOpen(); }}
      className="apps-pill"
    >
      {label}
    </button>
  );
}

export function PluginsBrowse({ model, onManage, onOpenApp, direction }: {
  model: PluginsModel;
  onManage: () => void;
  onOpenApp: (card: ToolkitCard) => void;
  direction: "forward" | "back";
}) {
  const searchRef = useRef<HTMLInputElement>(null);
  const row = (card: ToolkitCard) => (
    <AppRow key={card.slug} card={card} line={connectorDescription(card)} onOpen={() => onOpenApp(card)}
      end={<AppActionPill card={card} model={model} onOpen={() => onOpenApp(card)} />} />
  );
  const grid = (children: ReactNode) => <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 @xl:grid-cols-2">{children}</div>;
  const searchField = (
    <label data-apps-search="" data-results={model.searching ? "" : undefined} className={cn("apps-search flex min-w-0 shrink-0 items-center gap-2.5 px-4", model.searching ? "flex-1" : "w-full")}>
      <Search size={16} aria-hidden="true" className="shrink-0 text-ink-tertiary" />
      <input
        ref={searchRef}
        value={model.typed}
        onChange={(event) => model.setSearch(event.target.value)}
        placeholder={t("apps.simple.search")}
        aria-label={t("apps.simple.search")}
        dir="auto"
        className="min-w-0 flex-1 bg-transparent text-[15px] leading-5 text-ink placeholder:text-ink-tertiary focus:outline-none"
      />
    </label>
  );

  return (
    <div data-apps-view="browse" data-direction={direction} className="apps-view flex min-h-0 flex-1 flex-col">
      {model.searching ? (
        <div className="flex shrink-0 items-center gap-2 px-6 pb-3 pt-6">
          <button type="button" data-apps-back="" aria-label={t("apps.simple.back")}
            onClick={() => { model.setSearch(""); searchRef.current?.focus(); }}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors duration-100 hover:bg-ink/[0.06] hover:text-ink">
            <ChevronLeft size={18} aria-hidden="true" className="rtl:-scale-x-100" />
          </button>
          {searchField}
          <CloseButton onClose={model.close} />
        </div>
      ) : (
        <div className="flex shrink-0 flex-col gap-4 px-6 pb-3 pt-6">
          <div className="flex items-center gap-3">
            <h2 id="plugins-title" className="apps-title min-w-0 flex-1 truncate text-ink">{t("apps.simple.title")}</h2>
            <button type="button" data-apps-manage="" onClick={onManage}
              className="inline-flex h-8 shrink-0 items-center gap-2 rounded-full ps-1 pe-1.5 text-[15px] leading-5 text-ink-tertiary transition-colors duration-100 hover:text-ink">
              {model.connectedCards.length > 0 && (
                <span aria-hidden="true" className="flex -space-x-1.5 rtl:space-x-reverse">
                  {model.connectedCards.slice(0, 4).map((card) => (
                    <span key={card.slug} className="flex size-[22px] overflow-hidden rounded-[6px] ring-2 ring-[var(--apps-surface)]"><AppIcon card={card} className="size-full" /></span>
                  ))}
                </span>
              )}
              <span className="whitespace-nowrap">{model.connectedCount > 0 ? t("apps.connectedCount", { count: model.connectedCount }) : t("apps.simple.manageShort")}</span>
              <ChevronRight size={16} aria-hidden="true" className="rtl:-scale-x-100" />
            </button>
            <CloseButton onClose={model.close} />
          </div>
          {searchField}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("apps.categoriesAria")}>
            <button type="button" data-apps-filter="all" aria-pressed={model.category === null} onClick={() => model.pickCategory(null)} className="apps-chip">{t("apps.filter.all")}</button>
            {model.inline.map((name) => (
              <button key={name} type="button" data-apps-category={name} aria-pressed={model.category === name}
                onClick={() => model.pickCategory(model.category === name ? null : name)} className="apps-chip">
                {appCategoryLabel(name)}
              </button>
            ))}
            {model.more.length > 0 && (
              <SidebarPopoverMenu
                placement="below"
                triggerClassName=""
                ariaLabel={t("apps.moreCategories")}
                items={model.more.map((name) => ({ key: name, label: appCategoryLabel(name), active: model.category === name, onSelect: () => model.pickCategory(name) }))}
                renderTrigger={() => {
                  const picked = model.category !== null && model.more.includes(model.category);
                  return (
                    <span className="apps-chip" data-selected={picked ? "" : undefined}>
                      {picked ? appCategoryLabel(model.category!) : t("apps.more")}
                      <ChevronDown size={14} aria-hidden="true" />
                    </span>
                  );
                }}
              />
            )}
          </div>
        </div>
      )}
      <ViewBody scrollRef={model.scrollRef}>
        {model.notices}
        <div className="@container flex flex-col gap-6 pt-2">
          {!model.searching && model.sections.map((section) => (
            <section key={section.id} aria-labelledby={`apps-simple-${section.id}`} data-apps-section={section.id}>
              <div className="mb-1 flex items-center justify-between gap-3 px-2">
                <h3 id={`apps-simple-${section.id}`} className="apps-section-title min-w-0 truncate text-ink">{section.title}</h3>
                {section.viewAll && (
                  <button type="button" onClick={section.viewAll} className="shrink-0 text-[14px] leading-5 text-ink-tertiary transition-colors duration-100 hover:text-ink">{t("apps.viewAll")}</button>
                )}
              </div>
              {grid(section.cards.map(row))}
            </section>
          ))}
          <section aria-labelledby="apps-simple-list" data-apps-section="list">
            <div className="mb-1 flex items-center justify-between gap-3 px-2">
              <h3 id="apps-simple-list" className="apps-section-title min-w-0 truncate text-ink">{model.searching ? t("apps.simple.results") : model.listTitle}</h3>
            </div>
            <div ref={model.gridRef} className="grid grid-cols-1 gap-x-4 gap-y-0.5 @xl:grid-cols-2">
              {model.nativeCards}
              {model.renderList(row)}
            </div>
            {model.loading && <p className="apps-muted py-16 text-center text-[14px]">{t("connectors.loadingCatalog")}</p>}
            {model.empty && <p className="apps-muted py-16 text-center text-[14px]">{t("connectors.noAppsFound")}</p>}
            {model.showAll && (
              <div className="mt-4 flex justify-center">
                <button type="button" onClick={model.showAll.onClick} className="apps-pill" data-tone="field">{t("apps.showAll", { count: model.showAll.count })}</button>
              </div>
            )}
          </section>
        </div>
      </ViewBody>
    </div>
  );
}

export function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" data-tour="apps-close" onClick={onClose} aria-label={t("connectors.closeAria")}
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-100 hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
      <X size={18} aria-hidden="true" />
    </button>
  );
}
