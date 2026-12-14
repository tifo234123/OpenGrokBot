import { Crown } from "lucide-react";
import { memo, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

import { openBotContextMenu } from "@/lib/bot-menu";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { stateForBot } from "@/lib/mascot";
import { useShowThreads } from "@/lib/thread-preferences";
import { openBotRow, type Bot } from "@/state/store";

import { BotAvatar } from "../Avatar";
import { RenameTitle } from "../RenameTitle";
import { useVisibleMessages, type BotRowProps } from "../Sidebar";
import { sidebarBotStatus } from "../SidebarBotActivity";
import { renameBot } from "../SidebarTiles";
import { useBotUnread } from "../unread-notice";

export const HOME_PRESS_MS = 117;
export const LONG_PRESS_MS = 500;
const LONG_PRESS_SLOP_PX = 10;

const MARK = "absolute -right-0.5 -top-0.5 size-3.5 rounded-full ring-[3px] ring-app";

/** Runs the open a tile asked for: at once, or inside Home's push to the chat. */
export type HomeNavigate = (open: () => void) => void;
const atOnce: HomeNavigate = (open) => open();

export const HomeBotTile = memo(function HomeBotTile({ chief = false, navigate = atOnce, idle = 0, ...row }: BotRowProps & { chief?: boolean; navigate?: HomeNavigate; idle?: number }) {
  const { bot, selected, deleting, pendingQueued, dispatch, onMenu, renameRequest } = row;
  const [renaming, setRenaming] = useState(false);
  const showThreads = useShowThreads();
  const visible = useVisibleMessages(bot);
  const { waiting, working, failed, queued } = sidebarBotStatus(bot, pendingQueued, visible);
  const { unread, noticing } = useBotUnread(bot);
  const ref = useRef<HTMLDivElement>(null);
  const release = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const held = useRef(false);
  const endHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };
  useEffect(() => () => { clearTimeout(release.current); endHold(); }, []);
  const status = waiting ? t("sidebar.preview.waiting") : working ? t("chat.activity.working") : failed ? t("sidebar.preview.failed") : queued ? t("task.queued") : "";
  const label = [bot.name, chief ? t("sidebar.bot.chiefOfStaff") : "", status, unread ? t("task.unread") : ""].filter(Boolean).join(" · ");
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
    const tile = ref.current;
    if (tile) {
      tile.setAttribute("data-home-pressed", "");
      clearTimeout(release.current);
      release.current = setTimeout(() => tile.removeAttribute("data-home-pressed"), HOME_PRESS_MS);
    }
    navigate(() => openBotRow(dispatch, bot, showThreads, selected));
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
  return (
    <div
      ref={ref}
      role={renaming ? undefined : "button"}
      tabIndex={renaming ? undefined : 0}
      data-home-tile={bot.id}
      data-sidebar-bot-row={bot.id}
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
        {waiting ? (
          <span aria-hidden="true" className={cn(MARK, "flex size-[18px] items-center justify-center bg-warning text-[12px] font-black leading-none text-panel")}>!</span>
        ) : working ? <span aria-hidden="true" className={cn(MARK, "bg-success")} />
          : failed ? <span aria-hidden="true" className={cn(MARK, "bg-danger")} />
          : unread ? <span aria-hidden="true" className={cn(MARK, "bg-accent")} />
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

export function HomeBotGrid({ bots, chiefId, row, navigate, lead = false }: {
  bots: readonly Bot[]; chiefId: string | null; row: (bot: Bot) => BotRowProps; navigate?: HomeNavigate; lead?: boolean;
}) {
  if (bots.length === 0) return null;
  return (
    <div role="group" aria-label={t("home.bots")} data-home-grid className={cn("flex flex-wrap justify-center gap-x-4 gap-y-6 px-4", lead ? "pb-6 pt-10" : "pb-4 pt-2")}>
      {bots.map((bot, index) => <HomeBotTile key={bot.id} {...row(bot)} chief={bot.id === chiefId} navigate={navigate} idle={index} />)}
    </div>
  );
}

/** Each bot once, in the order the list shows them. */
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
