import type { ReactNode, RefObject } from "react";
import { accountToReconnect, hasActiveConnection, type ConnectorAccount, type ConnectorInventoryPhase, type ConnectorStatus } from "@/lib/connector-status";
import { reusableConnectionUrl, type PendingAuthorization } from "@/lib/connector-oauth";
import type { Bot } from "@/state/store";
import type { AppTileActions } from "../AppTile";
import type { ToolkitCard } from "../ServiceIcon";

/** What Simple mode's Apps modal reads from PluginsPanel, which keeps the connection state and the requests. */
export interface PluginsModel {
  dialogRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  gridRef: RefObject<HTMLDivElement | null>;
  close(): void;
  typed: string;
  setSearch(value: string): void;
  searching: boolean;
  loading: boolean;
  status: Record<string, ConnectorStatus>;
  cards: readonly ToolkitCard[];
  connectedCards: readonly ToolkitCard[];
  connectedCount: number;
  inline: readonly string[];
  more: readonly string[];
  category: string | null;
  pickCategory(category: string | null): void;
  sections: readonly { id: string; title: string; cards: readonly ToolkitCard[]; viewAll?: () => void }[];
  listTitle: string;
  renderList(row: (card: ToolkitCard) => ReactNode): ReactNode[];
  showAll: { count: number; onClick(): void } | null;
  notices: ReactNode;
  nativeCards: ReactNode;
  empty: boolean;
  row(card: ToolkitCard): AppRowState;
  actions: AppTileActions;
  usedBy(slug: string): readonly Bot[];
  canChangeBots: boolean;
  /** A first connection whose form asks something first (an account name, or on a Team Cloud who it is for). */
  asksFirst(slug: string): boolean;
  aliasSlug: string | null;
  aliasDraft: string;
  bots: readonly Bot[];
}

export interface AppRowState {
  serviceStatus: ConnectorStatus | undefined;
  pendingUrl: PendingAuthorization | undefined;
  busy: boolean;
  disabled: boolean;
  unavailableReason: string | null;
  included: boolean;
  phase: ConnectorInventoryPhase;
}

export type AppAction =
  | { kind: "add" }
  | { kind: "added" }
  | { kind: "included" }
  | { kind: "authenticate"; url: string | null; account: ConnectorAccount | null }
  | { kind: "unavailable"; reason: string };

/** The one action a row offers. */
export function appAction(state: AppRowState): AppAction {
  if (state.unavailableReason) return { kind: "unavailable", reason: state.unavailableReason };
  if (state.included) return { kind: "included" };
  const status = state.serviceStatus;
  const failed = Boolean(status?.status && /^(expired|failed)$/i.test(status.status));
  if (status?.pending && !failed) return { kind: "authenticate", url: reusableConnectionUrl(state.pendingUrl), account: null };
  if (hasActiveConnection(status)) return { kind: "added" };
  const reconnect = accountToReconnect(status);
  if (reconnect || failed) return { kind: "authenticate", url: null, account: reconnect ?? null };
  return { kind: "add" };
}

export type ManageStatus = "connected" | "authenticate" | "error";

/** How the Manage view names an installed app: working, waiting for a sign-in, or broken. */
export function manageStatus(status: ConnectorStatus | undefined): ManageStatus {
  if (hasActiveConnection(status)) return "connected";
  const failed = /^failed$/i.test(status?.status ?? "") || (status?.accounts ?? []).some((account) => /^failed$/i.test(account.status));
  return failed ? "error" : "authenticate";
}

/** Runs a row's action through the panel's own handlers. Returns true when it needs the app's page instead. */
export function runAppAction(card: ToolkitCard, state: AppRowState, model: Pick<PluginsModel, "actions" | "asksFirst">): boolean {
  const action = appAction(state);
  if (action.kind === "authenticate") {
    if (action.url) model.actions.openUrl(action.url);
    else if (action.account) model.actions.connect(card.slug, action.account.alias, action.account);
    else model.actions.connect(card.slug);
    return false;
  }
  if (action.kind !== "add") return action.kind === "added";
  if (model.asksFirst(card.slug)) {
    model.actions.toggleAlias(card.slug);
    return true;
  }
  model.actions.connect(card.slug);
  return false;
}

type CardSection = PluginsModel["sections"][number];

/** Suggested first, then each category without the apps Suggested already shows; a category left empty is dropped. */
export function browseSections(suggested: CardSection | null, categories: readonly CardSection[]): CardSection[] {
  const shown = new Set(suggested?.cards.map((card) => card.slug));
  const rest = categories.map((section) => ({ ...section, cards: section.cards.filter((card) => !shown.has(card.slug)) }))
    .filter((section) => section.cards.length > 0);
  return suggested && suggested.cards.length > 0 ? [suggested, ...rest] : rest;
}
