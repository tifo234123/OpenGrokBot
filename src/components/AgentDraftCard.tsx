import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";

import { cardsBySlug, loadAppCatalog, onAppCatalog, appCatalogMemory, type AppCatalog } from "@/lib/app-catalog-cache";
import { cn } from "@/lib/cn";
import { preloadConnectedApps } from "@/lib/connected-apps";
import { t } from "@/lib/i18n";
import { MAUS_COLORS } from "@/lib/mascot";
import { searchPluginsFor } from "@/lib/plugins-search";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { parseAgentDraft, type AgentDraft } from "../../shared/agent-draft";
import { BOT_PROFILE_LIMITS } from "../../shared/bot-profile";
import { MausAvatar } from "./Avatar";
import { KeepGeneralHint } from "./KeepGeneralHint";
import { ServiceIcon } from "./ServiceIcon";

function useAppCatalog(): AppCatalog | null {
  const [catalog, setCatalog] = useState(appCatalogMemory);
  useEffect(() => {
    const off = onAppCatalog(setCatalog);
    void loadAppCatalog().then(setCatalog).catch(() => {});
    return off;
  }, []);
  return catalog;
}

function useConnectedApps(slugs: readonly string[]): ReadonlySet<string> {
  const [connected, setConnected] = useState<ReadonlySet<string>>(new Set());
  const key = slugs.join(",");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    void preloadConnectedApps().then((inventory) => {
      if (alive) setConnected(new Set(Object.entries(inventory.services).filter(([, status]) => status.connected).map(([slug]) => slug)));
    }).catch(() => {});
    return () => { alive = false; };
  }, [key]);
  return connected;
}

/** The new agent's apps not connected yet, said once it is made: Plugins is where they are connected. */
function appsStillToConnect(draft: AgentDraft, connected: ReadonlySet<string>, labels: ReadonlyMap<string, { label: string }>): string[] {
  return draft.apps.filter((slug) => !connected.has(slug)).map((slug) => labels.get(slug)?.label ?? slug);
}

/** A Personality Creator draft, drawn in place of its JSON: the agent's face, name and job, its instructions (editable
 * before it is made), the apps it needs with Connect for each, and Create agent, which opens Add agent filled in. */
export function AgentDraftCard({ code }: { code: string }) {
  const dispatch = useStoreDispatch();
  const catalog = useAppCatalog();
  const cards = useMemo(() => catalog ? cardsBySlug(catalog) : null, [catalog]);
  const slugs = useMemo(() => cards ? new Set([...cards.keys()].map((slug) => slug.toLowerCase())) : null, [cards]);
  const draft = useMemo(() => parseAgentDraft(code, slugs), [code, slugs]);
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState<string | null>(null);
  const connected = useConnectedApps(draft?.apps ?? []);
  if (!draft) return null;
  const soul = prompt ?? draft.systemPrompt;
  const create = () => {
    const toConnect = appsStillToConnect(draft, connected, cards ?? new Map());
    dispatch({
      type: "newBot",
      prefill: { name: draft.name, look: { mascotBody: draft.body, color: draft.color }, soul: soul.trim() || draft.systemPrompt, apps: draft.apps },
      onCreated: (bot: Bot) => {
        if (toConnect.length) dispatch({ type: "notice", notice: { kind: "note", botName: null, text: t("agentDraft.appsToConnect", { name: bot.name, apps: toConnect.join(", ") }) } });
      },
    });
  };
  const connect = (label: string) => {
    searchPluginsFor(label);
    dispatch({ type: "togglePlugins", open: true, surface: "apps" });
  };
  return (
    <div data-agent-draft className="my-1 flex w-full max-w-[560px] flex-col gap-3 rounded-2xl border border-hairline/45 bg-card px-4 py-3.5 shadow-sm">
      <div className="flex items-center gap-3">
        <MausAvatar bodyId={draft.body} color={draft.color} bodyColor={MAUS_COLORS[draft.color]} size={48} animated={false} trackPointer={false} />
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-ink-tertiary">{t("agentDraft.title")}</div>
          <bdi dir="auto" data-agent-draft-name className="block truncate text-[16px] font-semibold leading-6 text-ink">{draft.name || t("agentDraft.unnamed")}</bdi>
          {draft.summary && <p dir="auto" className="text-[13px] leading-[18px] text-ink-secondary">{draft.summary}</p>}
        </div>
      </div>
      <div>
        <button type="button" aria-expanded={open} data-agent-draft-toggle onClick={() => setOpen((shown) => !shown)}
          className="flex w-full items-center justify-between gap-2 rounded-lg py-1 text-left text-[13px] font-medium text-ink">
          {t("agentDraft.instructions")}
          <ChevronDown size={15} aria-hidden="true" className={cn("shrink-0 text-ink-tertiary transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        </button>
        {open
          ? <>
            <textarea dir="auto" data-agent-draft-prompt value={soul} rows={Math.min(14, Math.max(5, soul.split("\n").length + 1))} maxLength={BOT_PROFILE_LIMITS.soul}
              aria-label={t("agentDraft.instructions")} onChange={(event) => setPrompt(event.target.value)}
              className="mt-1 w-full resize-y rounded-lg bg-inset px-2.5 py-2 text-[13px] leading-[19px] text-ink outline-none" />
            <KeepGeneralHint text={soul} />
          </>
          : <p dir="auto" className="line-clamp-2 text-[13px] leading-[18px] text-ink-secondary">{soul.replace(/\s+/g, " ")}</p>}
      </div>
      <div>
        <div className="pb-1 text-[13px] font-medium text-ink">{t("agentDraft.apps")}</div>
        {draft.apps.length === 0
          ? <p className="text-[13px] text-ink-secondary">{t("agentDraft.noApps")}</p>
          : <ul className="flex flex-col gap-1">
            {draft.apps.map((slug) => {
              const card = cards?.get(slug);
              const label = card?.label ?? slug;
              return (
                <li key={slug} data-agent-draft-app={slug} className="flex items-center gap-2.5 py-0.5">
                  <ServiceIcon card={{ slug, label, logo: card?.logo ?? null, domain: card?.domain ?? null }} className="size-7" />
                  <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{label}</span>
                  {connected.has(slug)
                    ? <span data-agent-draft-connected className="flex items-center gap-1 text-[12px] text-ink-secondary"><Check size={13} aria-hidden="true" />{t("connectors.card.connected")}</span>
                    : <button type="button" onClick={() => connect(label)} className="ui-button ui-button-sm rounded-full">{t("connectors.action.connect")}</button>}
                </li>
              );
            })}
          </ul>}
      </div>
      <div className="flex justify-end">
        <button type="button" data-agent-draft-create onClick={create} className="ui-button ui-button-md ui-button-primary inline-flex items-center gap-1.5 rounded-full px-4">
          <Plus size={15} aria-hidden="true" />{t("agentDraft.create")}
        </button>
      </div>
    </div>
  );
}

/** The draft's place while its block is still being written. */
export function AgentDraftPending() {
  return <div data-agent-draft-pending className="my-1 w-full max-w-[560px] rounded-2xl border border-hairline/45 bg-card px-4 py-3 text-[13px] text-ink-secondary">{t("agentDraft.drafting")}</div>;
}
