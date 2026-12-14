import { Crown, Phone } from "lucide-react";
import { memo, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";

import { openBotContextMenu } from "@/lib/bot-menu";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useLiveMedia } from "@/lib/live-call-media";
import { stateForBot } from "@/lib/mascot";
import { reducedMotion } from "@/lib/onboarding";
import { useShowThreads } from "@/lib/thread-preferences";
import { openBotRow, type Bot } from "@/state/store";

import { BotAvatar } from "../Avatar";
import { liveBadgeFor } from "../LiveCallPill";
import { RenameTitle } from "../RenameTitle";
import { useVisibleMessages, type BotRowProps } from "../Sidebar";
import { sidebarBotStatus } from "../SidebarBotActivity";
import { renameBot } from "../SidebarTiles";
import { useBotUnread } from "../unread-notice";

export const HOME_PRESS_MS = 120;
export const LONG_PRESS_MS = 500;
const LONG_PRESS_SLOP_PX = 10;

const TILE = "[data-home-tile]";
const MARK = "absolute -right-0.5 -top-0.5 size-3.5 rounded-full ring-[3px] ring-app";
const BADGE = "flex size-[18px] items-center justify-center text-panel";

export type HomeNavigate = (open: () => void) => void;
const atOnce: HomeNavigate = (open) => open();

export function closingList(close: () => void): HomeNavigate {
  return (open) => {
    open();
    close();
  };
}

type TileProps = BotRowProps & { chief?: boolean; navigate?: HomeNavigate; idle?: number; tabStop?: boolean };

export const HomeBotTile = memo(function HomeBotTile({ chief = false, navigate = atOnce, idle = 0, tabStop = true, ...row }: TileProps) {
  const { bot, selected, deleting, pendingQueued, liveCall, dispatch, onMenu, renameRequest } = row;
  const [renaming, setRenaming] = useState(false);
  const showThreads = useShowThreads();
  const liveMedia = useLiveMedia();
  const visible = useVisibleMessages(bot);
  const { waiting, working, failed, teammateWait, queued } = sidebarBotStatus(bot, pendingQueued, visible);
  const { unread, noticing } = useBotUnread(bot);
  const onLiveCall = liveBadgeFor(bot.id, liveMedia, liveCall);
  const ref = useRef<HTMLDivElement>(null);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const held = useRef(false);
  const endHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };
  useEffect(() => () => { clearTimeout(opening.current); endHold(); }, []);
  const status = waiting ? t("sidebar.preview.waiting") : working ? t("chat.activity.working") : failed ? t("sidebar.preview.failed") : teammateWait ? t("sidebar.preview.waitingOnTeammate") : queued ? t("task.queued") : "";
  const label = [bot.name, chief ? t("sidebar.bot.chiefOfStaff") : "", onLiveCall ? t("call.live.badge") : "", status, unread ? t("task.unread") : ""].filter(Boolean).join(" · ");
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    held.current = false;
    if (event.pointerType === "mouse" || renaming) return;
    const { clientX: x, clientY: y } = event;
    endHold();
    hold.current = { x, y, timer: setTimeout(() => {
      hold.current = null;
      held.current = true;
      onMenu({ botId: bot.id, x, y });
    }, LONG_PRESS_MS) };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (hold.current && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > LONG_PRESS_SLOP_PX) endHold();
  };
  const open = () => {
    if (held.current) {
      held.current = false;
      return;
    }
    if (opening.current !== undefined) return;
    const go = () => {
      opening.current = undefined;
      ref.current?.removeAttribute("data-home-pressed");
      navigate(() => openBotRow(dispatch, bot, showThreads, selected));
    };
    if (reducedMotion()) return go();
    ref.current?.setAttribute("data-home-pressed", "");
    opening.current = setTimeout(go, HOME_PRESS_MS);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (renaming) return;
    const menuKey = event.key === "ContextMenu" || (event.shiftKey && event.key === "F10");
    if (!menuKey && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (!menuKey) return open();
    const rect = event.currentTarget.getBoundingClientRect();
    onMenu({ botId: bot.id, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  };
  const mark = (kind: string, look: string, glyph?: ReactNode) => <span data-home-mark={kind} aria-hidden="true" className={cn(MARK, look)}>{glyph}</span>;
  return (
    <div
      ref={ref}
      role={renaming ? undefined : "button"}
      tabIndex={renaming ? undefined : tabStop ? 0 : -1}
      data-home-tile={bot.id}
      aria-label={renaming ? undefined : label}
      aria-current={selected && !renaming ? "page" : undefined}
      aria-busy={deleting || undefined}
      onClick={(event: MouseEvent) => { if (!renaming && !(event.target instanceof HTMLInputElement)) open(); }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endHold}
      onPointerCancel={endHold}
      onPointerLeave={endHold}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => openBotContextMenu(onMenu, bot.id, event)}
      className="flex w-[104px] cursor-pointer select-none [-webkit-touch-callout:none] flex-col items-center gap-2.5 rounded-2xl pb-1 pt-1 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <span className="relative flex">
        <span data-home-avatar style={{ "--home-idle": idle % 7 } as React.CSSProperties} className="flex rounded-full">
          <BotAvatar bot={bot} state={stateForBot({ ...bot, messages: visible })} size={88} motion="none" motionKey={0} animated={working || noticing} />
        </span>
        {chief && (
          <span data-testid="home-chief-badge" aria-hidden="true" className="absolute -bottom-1 -right-1 flex size-[26px] items-center justify-center rounded-full bg-warning text-accent-ink ring-[3px] ring-app">
            <Crown size={13} strokeWidth={2} fill="currentColor" />
          </span>
        )}
        {onLiveCall ? mark("live-call", cn(BADGE, "bg-success"), <Phone size={10} strokeWidth={2.5} />)
          : waiting ? mark("waiting", cn(BADGE, "bg-warning text-[12px] font-black leading-none"), "!")
          : working ? mark("working", "bg-success")
          : failed ? mark("failed", "bg-danger")
          : teammateWait ? mark("teammate-wait", "bg-accent")
          : unread ? mark("unread", "bg-accent")
          : null}
      </span>
      <span dir="auto" className="flex w-full min-w-0 justify-center">
        <RenameTitle
          value={bot.name}
          editRequest={renameRequest}
          onCommit={(name) => renameBot(dispatch, bot.id, name)}
          onEditingChange={setRenaming}
          className="min-w-0 truncate text-center text-[14px] leading-[18px] text-ink"
          inputClassName="w-full rounded bg-inset px-1 text-center text-[14px] leading-[18px]"
        />
      </span>
    </div>
  );
});

const MOVE_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);

function tileForKey(tiles: HTMLElement[], from: number, key: string, rtl: boolean): HTMLElement | undefined {
  if (key === "Home") return tiles[0];
  if (key === "End") return tiles.at(-1);
  if (key === "ArrowLeft" || key === "ArrowRight") return tiles[from + ((key === "ArrowRight") === rtl ? -1 : 1)];
  const here = tiles[from]!.getBoundingClientRect();
  let nearest: { tile: HTMLElement; rows: number; aside: number } | undefined;
  for (const tile of tiles) {
    const box = tile.getBoundingClientRect();
    const rows = key === "ArrowDown" ? box.top - here.top : here.top - box.top, aside = Math.abs(box.left - here.left);
    if (rows < 1) continue;
    if (!nearest || rows < nearest.rows - 1 || (rows < nearest.rows + 1 && aside < nearest.aside)) nearest = { tile, rows, aside };
  }
  return nearest?.tile;
}

function useOffscreenMarks(grid: RefObject<HTMLElement | null>, ids: string) {
  useEffect(() => {
    if (!grid.current || typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) entry.target.toggleAttribute("data-home-offscreen", !entry.isIntersecting);
    });
    for (const tile of grid.current.querySelectorAll(TILE)) seen.observe(tile);
    return () => seen.disconnect();
  }, [grid, ids]);
}

const PAD = { list: "pb-4 pt-2", lead: "pb-6 pt-10", desk: "pb-4 pt-[42px]" } as const;

export function HomeBotGrid({ bots, chiefId, row, navigate, pad = "list" }: {
  bots: readonly Bot[]; chiefId: string | null; row: (bot: Bot) => BotRowProps; navigate?: HomeNavigate; pad?: keyof typeof PAD;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  useOffscreenMarks(grid, bots.map((bot) => bot.id).join("\n"));
  if (bots.length === 0) return null;
  const tabStop = bots.some((bot) => bot.id === focused) ? focused : bots[0]!.id;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = event.target;
    if (!MOVE_KEYS.has(event.key) || event.altKey || event.ctrlKey || event.metaKey || !(from instanceof HTMLElement) || !from.matches(TILE)) return;
    const tiles = [...event.currentTarget.querySelectorAll<HTMLElement>(TILE)];
    const next = tileForKey(tiles, tiles.indexOf(from), event.key, getComputedStyle(event.currentTarget).direction === "rtl");
    event.preventDefault();
    next?.focus();
  };
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const id = event.target.closest(TILE)?.getAttribute("data-home-tile");
    if (id) setFocused(id);
  };
  return (
    <div ref={grid} role="group" aria-label={t("home.bots")} data-home-grid onKeyDown={onKeyDown} onFocus={onFocus} className={cn("flex flex-wrap justify-center gap-x-4 gap-y-6 px-4", PAD[pad])}>
      {bots.map((bot, index) => <HomeBotTile key={bot.id} {...row(bot)} chief={bot.id === chiefId} navigate={navigate} idle={index} tabStop={bot.id === tabStop} />)}
    </div>
  );
}

export function homeGridBots(...lists: readonly (readonly (Bot | null | undefined)[])[]): Bot[] {
  const seen = new Set<string>();
  const bots: Bot[] = [];
  for (const list of lists) for (const bot of list) {
    if (!bot || seen.has(bot.id)) continue;
    seen.add(bot.id);
    bots.push(bot);
  }
  return bots;
}
