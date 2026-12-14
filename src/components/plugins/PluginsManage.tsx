import { useRef } from "react";
import { FileText, Loader2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { listedConnection } from "@/lib/app-catalog";
import type { ToolkitCard } from "../ServiceIcon";
import { skillDisplayName } from "../skills/skill-data";
import { AppRow } from "./AppRow";
import { CollapsingHeader, useScrolledPast, ViewBody } from "./CollapsingHeader";
import { useConnectorTools } from "./connector-tools";
import { manageStatus, runAppAction, type PluginsModel } from "./plugins-model";
import type { PrivateSkill } from "./use-private-skills";

/** "1 connector", with its tools once they are known. */
export function connectorMeta(tools: number | null): string {
  if (!tools) return t("apps.simple.oneConnector");
  return tools === 1 ? t("apps.simple.oneConnectorOneTool") : t("apps.simple.oneConnectorTools", { count: tools });
}

export function PluginsManage({ model, skills, onBack, onOpenApp, onOpenSkill, direction }: {
  model: PluginsModel;
  skills: PrivateSkill[] | null;
  onBack: () => void;
  onOpenApp: (card: ToolkitCard) => void;
  onOpenSkill: (skill: PrivateSkill) => void;
  direction: "forward" | "back";
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const collapsed = useScrolledPast(scrollRef, titleRef);
  const tools = useConnectorTools();
  const installed = model.cards.filter((card) => listedConnection(model.status[card.slug]));

  return (
    <div data-apps-view="manage" data-direction={direction} className="apps-view flex min-h-0 flex-1 flex-col">
      <CollapsingHeader back={{ label: t("apps.simple.title"), onClick: onBack }} compactTitle={t("apps.simple.manageShort")} collapsed={collapsed} onClose={model.close} />
      <ViewBody scrollRef={scrollRef}>
        <h2 ref={titleRef} id="plugins-title" className="apps-big-title pb-5 pt-1 text-ink">{t("apps.simple.manageTitle")}</h2>
        <section aria-labelledby="apps-installed" className="@container">
          <h3 id="apps-installed" className="apps-muted px-2 pb-1 text-[13px] font-medium leading-[18px]">{t("apps.simple.installed")}</h3>
          {installed.length === 0 ? (
            <p className="apps-muted px-2 py-6 text-[14px]">{model.loading ? t("connectors.empty.loadingTitle") : t("apps.simple.noneInstalled")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 @xl:grid-cols-2">
              {installed.map((card) => {
                const state = model.row(card);
                const status = manageStatus(state.serviceStatus);
                const count = tools?.[card.slug]?.length ?? null;
                return (
                  <AppRow key={card.slug} card={card} line={connectorMeta(count)} onOpen={() => onOpenApp(card)} end={
                    state.busy ? <Loader2 size={14} className="animate-spin text-ink-tertiary" aria-hidden="true" />
                      : status === "connected" ? <span data-apps-status="connected" className="apps-status-ok px-1 text-[14px] leading-5">{t("apps.simple.connected")}</span>
                        : status === "error" ? <span data-apps-status="error" className="apps-status-bad px-1 text-[14px] leading-5">{t("apps.simple.error")}</span>
                          : (
                            <button type="button" data-apps-status="authenticate" className="apps-pill" data-tone="field" disabled={state.disabled}
                              onClick={() => { runAppAction(card, state, model); }}>
                              {t("apps.simple.authenticate")}
                            </button>
                          )
                  } />
                );
              })}
            </div>
          )}
        </section>
        {skills && skills.length > 0 && (
          <section aria-labelledby="apps-private" className="@container mt-6">
            <h3 id="apps-private" className="apps-muted px-2 pb-1 text-[13px] font-medium leading-[18px]">{t("apps.simple.private")}</h3>
            <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 @xl:grid-cols-2">
              {skills.map((entry) => {
                const name = skillDisplayName(entry.skill);
                return (
                  <div key={`${entry.bot.id}:${entry.skill.name}`} data-apps-skill={entry.skill.name} data-clickable="" className="apps-row relative flex min-w-0 items-center gap-3 px-2 py-2">
                    <button type="button" onClick={() => onOpenSkill(entry)} aria-label={name} className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                    <span aria-hidden="true" className="apps-icon flex items-center justify-center bg-ink/[0.07] text-ink-secondary"><FileText size={20} /></span>
                    <div className="pointer-events-none relative min-w-0 flex-1">
                      <div dir="auto" className="truncate text-[15px] leading-5 text-ink">{name}</div>
                      <div dir="auto" className="apps-muted truncate text-[14px] leading-5">{t("apps.simple.skillMeta", { bot: entry.bot.name })}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </ViewBody>
    </div>
  );
}
