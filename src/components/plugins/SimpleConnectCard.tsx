import { Check, Loader2, RefreshCw, Settings } from "lucide-react";
import { botButton } from "@/lib/bot-button";
import { t } from "@/lib/i18n";
import type { MausColor } from "@/lib/mascot";
import type { Message } from "@/state/store";
import type { ToolkitCard } from "../ServiceIcon";
import { AppIcon } from "./AppRow";
import { useConnectorTools } from "./connector-tools";
import "@/styles/plugins.css";

export type ConnectCardState = "authorize" | "waiting" | "added" | "stopped";

export function connectCardState(connector: Pick<NonNullable<Message["connector"]>, "status" | "stopped">): ConnectCardState {
  if (connector.status === "connected") return "added";
  if (connector.stopped) return "stopped";
  return connector.status === "authorizing" ? "waiting" : "authorize";
}

/** Simple mode's connect card: the app, then Authorize; once the page is open, waiting with Reopen; once signed in,
 * its tools and Added. Authorize is the asking bot's own button when `color` is given, else an outlined pill. */
export function SimpleConnectCard({ connector, color, busy, error, labelNeeded, label, onLabel, onAuthorize, onResume }: {
  connector: NonNullable<Message["connector"]>;
  color?: MausColor;
  busy: boolean;
  error: string | null;
  labelNeeded: { message: string } | null;
  label: string;
  onLabel: (value: string) => void;
  onAuthorize: () => void;
  onResume: () => void;
}) {
  const tools = useConnectorTools();
  const state = connectCardState(connector);
  const card: ToolkitCard = { slug: connector.slug, label: connector.label, blurb: connector.description ?? "", logo: null, domain: null };
  const count = tools?.[connector.slug]?.length ?? 0;
  const authorize = botButton(color, "inline-flex h-7 shrink-0 items-center gap-2 rounded-full px-3.5 text-[14px] font-medium leading-5 transition-colors duration-100 disabled:opacity-50", "connect-card-authorize text-ink");
  return (
    <div role="group" aria-label={connector.label} data-tour="connector" data-connect-card={state} className="connect-card">
      <div key={state} className="connect-card-state">
        <div className="flex items-center gap-3">
          <AppIcon card={card} className="size-10" />
          <div className="min-w-0 flex-1">
            <div dir="auto" className="truncate text-[15px] font-semibold leading-5 text-ink">{connector.label}</div>
            <div dir="auto" title={state === "added" && count ? undefined : connector.description} className="truncate text-[14px] leading-5 text-ink-tertiary">
              {state === "added" && count ? (count === 1 ? t("apps.simple.oneTool") : t("apps.simple.toolCount", { count })) : connector.description}
            </div>
          </div>
          {state === "added" ? (
            <span data-connect-added="" className="connect-card-added inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-3 text-[14px] font-medium leading-5">
              <Check size={14} strokeWidth={2.5} aria-hidden="true" />{t("apps.simple.added")}
            </span>
          ) : state === "authorize" ? (
            <button type="button" data-connect-authorize="" disabled={busy || (labelNeeded !== null && !label.trim())} onClick={onAuthorize}
              className={authorize.className} style={authorize.style}>
              {busy && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {connector.status === "failed" ? t("connectors.card.tryAgain") : t("apps.simple.authorize")}
            </button>
          ) : null}
        </div>
        {state === "waiting" && (
          <div data-connect-waiting="" className="mt-3 flex items-center gap-2 border-t border-ink/[0.08] pt-3 text-[14px] leading-5 text-ink-tertiary">
            <Settings size={14} aria-hidden="true" className="shrink-0 animate-[spin_2s_linear_infinite] motion-reduce:animate-none" />
            <span className="min-w-0 flex-1 truncate">{t("apps.simple.waiting", { app: connector.label })}</span>
            <button type="button" data-connect-reopen="" onClick={onAuthorize} disabled={busy} className="shrink-0 font-medium text-ink-secondary transition-colors duration-100 hover:text-ink disabled:opacity-50">
              {t("apps.simple.reopen")}
            </button>
          </div>
        )}
        {state === "added" && !connector.resumed && (
          <div className="mt-3 flex justify-end">
            <button type="button" onClick={onResume} disabled={busy} className="inline-flex items-center gap-1.5 text-[14px] font-medium leading-5 text-ink-secondary hover:text-ink disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
              {t("connectors.card.continueTask")}
            </button>
          </div>
        )}
        {state === "stopped" && <p className="mt-2 text-[13px] leading-[18px] text-ink-tertiary">{t("chat.turnStopped")}</p>}
        {labelNeeded && state === "authorize" && (
          <form className="mt-3" onSubmit={(event) => { event.preventDefault(); if (label.trim()) onAuthorize(); }}>
            <p role="alert" className="text-[13px] text-danger">{labelNeeded.message}</p>
            <input value={label} maxLength={64} onChange={(event) => onLabel(event.target.value)} placeholder={t("connectors.aliasPlaceholder")}
              aria-label={t("connectors.aliasAriaAnother", { service: connector.label })}
              className="apps-search mt-2 w-full px-3 text-[14px] text-ink placeholder:text-ink-tertiary focus:outline-none" />
          </form>
        )}
        {error && !labelNeeded && <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p>}
      </div>
    </div>
  );
}
