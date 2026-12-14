import { useRef, useState } from "react";
import { ArrowUpRight, Box, Check, ChevronRight, Link2, Loader2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { connectorDescription } from "@/lib/app-catalog";
import { copyText } from "@/lib/copy-text";
import { hasActiveConnection, needsReconnect } from "@/lib/connector-status";
import type { ToolkitCard } from "../ServiceIcon";
import { AppIcon } from "./AppRow";
import { CollapsingHeader, useScrolledPast, ViewBody } from "./CollapsingHeader";
import { AppActionPill } from "./PluginsBrowse";
import { toolLines, toolTitle, useConnectorTools } from "./connector-tools";
import type { PluginsModel } from "./plugins-model";

export function sourceUrl(card: Pick<ToolkitCard, "domain">): string | null {
  const domain = card.domain?.trim();
  return domain && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain) ? `https://${domain}` : null;
}

export function PluginDetail({ card, model, backLabel, onBack, onTools, direction }: {
  card: ToolkitCard;
  model: PluginsModel;
  backLabel: string;
  onBack: () => void;
  onTools: () => void;
  direction: "forward" | "back";
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const collapsed = useScrolledPast(scrollRef, titleRef);
  const tools = useConnectorTools();
  const [copied, setCopied] = useState(false);
  const state = model.row(card);
  const status = state.serviceStatus;
  const accounts = status?.accounts ?? [];
  const connected = hasActiveConnection(status);
  const source = sourceUrl(card);
  const count = tools?.[card.slug]?.length ?? 0;
  const usedBy = model.usedBy(card.slug);
  const aliasOpen = model.aliasSlug === card.slug;

  return (
    <div data-apps-view="detail" data-direction={direction} className="apps-view flex min-h-0 flex-1 flex-col">
      <CollapsingHeader back={{ label: backLabel, onClick: onBack }} compactTitle={card.label} collapsed={collapsed} onClose={model.close} />
      <ViewBody scrollRef={scrollRef}>
        <div data-apps-detail={card.slug} className="flex items-start gap-4 pt-1">
          <AppIcon card={card} className="size-14" />
          <div className="min-w-0 flex-1">
            <h2 ref={titleRef} id="plugins-title" dir="auto" className="apps-detail-title truncate text-ink">{card.label}</h2>
            {source && (
              <a href={source} target="_blank" rel="noreferrer" data-apps-source="" className="apps-muted inline-flex items-center gap-1 text-[14px] leading-5 hover:text-ink">
                {t("apps.simple.viewSource")}<ArrowUpRight size={14} aria-hidden="true" />
              </a>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2 pt-1">
            {source && (
              <button type="button" data-apps-share="" className="apps-pill" data-tone="field"
                onClick={() => void copyText(source).then((result) => { if (result === "copied") { setCopied(true); setTimeout(() => setCopied(false), 1200); } })}>
                {copied ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
                {copied ? t("apps.simple.copied") : t("apps.simple.share")}
              </button>
            )}
            {connected && accounts.length > 0 ? (
              <button type="button" data-apps-uninstall="" className="apps-pill" data-tone="field" disabled={state.busy}
                onClick={() => model.actions.disconnect({ slug: card.slug, label: card.label, account: accounts.find((account) => /^active$/i.test(account.status)) ?? accounts[0]! })}>
                {t("apps.simple.uninstall")}
              </button>
            ) : (
              <AppActionPill card={card} model={model} onOpen={() => undefined} />
            )}
          </div>
        </div>
        <p dir="auto" className="apps-muted mt-4 text-[15px] leading-[22px]">{connectorDescription(card)}</p>

        {aliasOpen && (
          <form className="mt-4 flex items-center gap-2" onSubmit={(event) => {
            event.preventDefault();
            const alias = model.aliasDraft.trim();
            if (alias) model.actions.connect(card.slug, alias); else model.actions.aliasRequired();
          }}>
            <input autoFocus value={model.aliasDraft} maxLength={64} onChange={(event) => model.actions.setAliasDraft(event.target.value)}
              placeholder={t("connectors.aliasPlaceholder")} aria-label={t("connectors.aliasAriaNew", { service: card.label })}
              className="apps-search min-w-0 flex-1 px-4 text-[15px] text-ink placeholder:text-ink-tertiary focus:outline-none" />
            <button type="submit" className="apps-pill" disabled={state.busy || !model.aliasDraft.trim()}>
              {state.busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : t("connectors.action.continue")}
            </button>
          </form>
        )}

        {count > 0 && (
          <button type="button" data-apps-tools="" onClick={onTools}
            className="apps-group apps-row mt-6 flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-ink/[0.04]">
            <Box size={16} aria-hidden="true" className="shrink-0 text-ink-tertiary" />
            <span className="flex-1 text-[15px] leading-5 text-ink">{t("apps.simple.tools")}</span>
            <span className="apps-muted text-[14px] tabular-nums">{count}</span>
            <ChevronRight size={16} aria-hidden="true" className="text-ink-tertiary rtl:-scale-x-100" />
          </button>
        )}

        {connected && (
          <div className="mt-6 flex items-center gap-3 px-1 text-[14px] leading-5">
            <span className="apps-muted min-w-0 flex-1 truncate">
              {usedBy.length ? t("apps.usedBy", { names: usedBy.map((bot) => bot.name).join(", ") }) : t("apps.usedByNone")}
            </span>
            {model.canChangeBots && (
              <button type="button" onClick={() => model.actions.changeBots(card.slug)} className="shrink-0 text-ink-secondary hover:text-ink">{t("apps.usedByChange")}</button>
            )}
          </div>
        )}

        {accounts.length > 0 && (
          <section className="mt-6">
            <h3 className="apps-muted px-1 pb-1.5 text-[13px] font-medium leading-[18px]">{t("apps.simple.accounts")}</h3>
            <div className="apps-group">
              {accounts.map((account) => (
                <div key={account.id} className="flex items-center gap-3 px-4 py-2.5 text-[14px] leading-5">
                  <span dir="auto" className="min-w-0 flex-1 truncate text-ink">{account.alias || account.id}</span>
                  <span className={/^active$/i.test(account.status) ? "apps-status-ok" : /^failed$/i.test(account.status) ? "apps-status-bad" : "apps-muted"}>{account.status.toLowerCase()}</span>
                  {needsReconnect(account) && (
                    <button type="button" disabled={state.busy} onClick={() => model.actions.connect(card.slug, account.alias, account)} className="text-ink-secondary hover:text-ink disabled:opacity-50">{t("connectors.action.reconnect")}</button>
                  )}
                  <button type="button" disabled={state.busy} onClick={() => model.actions.disconnect({ slug: card.slug, label: card.label, account })}
                    className="text-ink-secondary hover:text-danger disabled:opacity-50"
                    aria-label={t("connectors.disconnectAria", { account: account.alias || account.id, service: card.label })}>
                    {t("connectors.disconnect")}
                  </button>
                </div>
              ))}
            </div>
            {connected && (
              <button type="button" onClick={() => model.actions.toggleAlias(card.slug)} className="mt-2 px-1 text-[14px] leading-5 text-ink-secondary hover:text-ink">
                {t("connectors.action.addAccount")}
              </button>
            )}
          </section>
        )}
      </ViewBody>
    </div>
  );
}

export function PluginTools({ card, model, onBack, direction }: { card: ToolkitCard; model: PluginsModel; onBack: () => void; direction: "forward" | "back" }) {
  const tools = useConnectorTools();
  const list = tools?.[card.slug] ?? [];
  const lines = toolLines(list, card.slug);
  return (
    <div data-apps-view="tools" data-direction={direction} className="apps-view flex min-h-0 flex-1 flex-col">
      <CollapsingHeader back={{ label: "", onClick: onBack }} compactTitle={card.label} collapsed centredTitle onClose={model.close} />
      <ViewBody>
        <h2 id="plugins-title" className="sr-only">{card.label}</h2>
        <div className="flex items-baseline gap-2 px-1 pb-2 pt-5">
          <h3 className="text-[15px] font-medium leading-5 text-ink">{t("apps.simple.tools")}</h3>
          <span className="apps-muted text-[15px] tabular-nums">{list.length}</span>
        </div>
        {tools === null ? (
          <Loader2 size={16} className="mx-auto my-10 animate-spin text-ink-tertiary" aria-label={t("skills.modal.loading")} />
        ) : (
          <div data-apps-tool-list="" className="apps-group">
            {list.map((tool, index) => (
              <div key={tool.name} data-apps-tool={tool.name} title={tool.name} className="flex min-w-0 items-start gap-3 px-4 py-3">
                <Box size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-tertiary" />
                <div className="min-w-0 flex-1">
                  <div dir="auto" className="truncate text-[15px] leading-5 text-ink">{toolTitle(tool.name, card.slug)}</div>
                  {lines[index] && <div dir="auto" title={lines[index]} className="apps-muted truncate text-[14px] leading-5">{lines[index]}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </ViewBody>
    </div>
  );
}
