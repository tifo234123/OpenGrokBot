import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, Ellipsis, Plus, Users, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { imeComposing } from "@/lib/send-key";
import { useShowThreads } from "@/lib/thread-preferences";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { openBot, type Bot } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { BotAvatar } from "../Avatar";
import { canAddAgent } from "../NoAgents";
import { startRoom } from "../SidebarNewRoomPanel";
import { useCaptionChrome, WindowDragStrip } from "../DesktopCapabilities";
import { askForMore, endCompose } from "./compose-state";
import { clickAdds, pickerRows, recipients, type PickerAction, type PickerRow } from "./to-picker";

const ACTION = {
  bot: { label: "newChat.createBot", icon: Plus },
  group: { label: "newChat.createGroup", icon: Users },
  more: { label: "newChat.more", icon: Ellipsis },
} as const satisfies Record<PickerAction, { label: string; icon: typeof Plus }>;

/** Simple mode's new message, in the chat column: "To:" with the picked bots as chips, and under it the ways to start
 * and the bots to pick. Enter opens a chat with one bot or a group chat with several; Tab adds the highlighted bot. */
export function ToPicker() {
  const allBots = useStoreSelector((state) => state.bots);
  const rooms = useStoreSelector((state) => state.groups);
  const team = useStoreSelector((state) => state.config?.team);
  const dispatch = useStoreDispatch();
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const canCreate = canAddAgent(useOwnerOrAdmin(), team);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [group, setGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [first, setFirst] = useState("");
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const highlightedRef = useRef<HTMLButtonElement>(null);
  const { noDragStyle } = useCaptionChrome();
  const rows = pickerRows(allBots, query, picked, { group, canCreate, more: picked.length === 0 && !group, rooms: rooms.filter((room) => !room.dm) });
  const selected = rows.length ? Math.min(cursor, rows.length - 1) : -1;
  const highlighted = selected >= 0 ? rows[selected] : undefined;
  const pickedBots = picked.flatMap((id) => allBots.filter((bot) => bot.id === id));

  const where = useStoreSelector((state) => `${state.activeView}:${state.selectedId ?? ""}`);
  const startedAt = useRef(where);
  useEffect(() => { if (where !== startedAt.current) endCompose(); }, [where]);
  useEffect(() => { input.current?.focus(); }, []);
  useLayoutEffect(() => { highlightedRef.current?.scrollIntoView({ block: "nearest" }); }, [selected]);

  const add = (bot: Bot) => {
    setPicked((list) => list.includes(bot.id) ? list : [...list, bot.id]);
    setQuery("");
    setCursor(0);
    input.current?.focus();
  };
  const remove = (id: string) => { setPicked((list) => list.filter((entry) => entry !== id)); input.current?.focus(); };
  const open = (ids: readonly string[], text = "") => {
    const members = ids.flatMap((id) => allBots.filter((bot) => bot.id === id));
    const message = text.trim();
    if (members.length === 1) {
      const bot = members[0]!;
      if (showThreads && !message) dispatch({ type: "newTask", botId: bot.id });
      else openBot(dispatch, bot, false);
      if (message) dispatch({ type: "send", botId: bot.id, text: message });
    } else if (!startRoom(store, members, { name: groupName, firstMessage: message })) return;
    endCompose();
  };
  const openRoom = (id: string) => { dispatch({ type: "select", id }); endCompose(); };
  const run = (row: PickerRow) => {
    if (row.kind === "room") return openRoom(row.room.id);
    if (row.kind === "bot") return clickAdds(picked, group) ? add(row.bot) : open([row.bot.id]);
    if (row.action === "bot") { endCompose(); dispatch({ type: "newBot" }); return; }
    if (row.action === "more") { askForMore(); return; }
    setGroup(true);
    setCursor(0);
    input.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (imeComposing(event.nativeEvent)) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (rows.length) setCursor((selected + (event.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length);
    } else if (event.key === "Tab" && !event.shiftKey && highlighted?.kind === "bot") {
      event.preventDefault();
      add(highlighted.bot);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if ((highlighted?.kind === "action" || highlighted?.kind === "room") && !picked.length) run(highlighted);
      else open(recipients(picked, highlighted, query));
    } else if (event.key === "Backspace" && query === "" && picked.length) {
      setPicked((list) => list.slice(0, -1));
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (query) setQuery("");
      else endCompose();
    }
  };

  const placeholder = picked.length || group ? t("newChat.addAnother") : t("newChat.placeholder");
  const naming = group || picked.length > 1;
  const canSend = picked.length > 0 && first.trim() !== "";
  const messageLabel = picked.length ? t("newChat.messageTo", { names: pickedBots.map((bot) => bot.name).join(", ") }) : t("newChat.messageFirst");
  return (
    <main data-to-picker={group || picked.length ? "group" : "one"} className="relative flex h-full min-w-0 flex-1 flex-col bg-app">
      <WindowDragStrip />
      <div style={noDragStyle} className="to-picker-head relative z-10 flex min-h-11 flex-wrap items-center gap-1.5 border-b border-hairline px-4 py-1.5">
        <label htmlFor="to-picker-input" className="shrink-0 text-[15px] leading-[22px] text-ink-tertiary">{t("newChat.to")}</label>
        {pickedBots.map((bot) => (
          <span key={bot.id} data-to-chip={bot.id} className="to-picker-chip flex h-7 max-w-[220px] shrink-0 items-center gap-1.5 rounded-full bg-ink/[0.08] ps-1 pe-1 text-[14px] leading-5 text-ink">
            <BotAvatar bot={bot} size={20} animated={false} />
            <span dir="auto" className="min-w-0 truncate font-medium">{bot.name}</span>
            <button type="button" onClick={() => remove(bot.id)} aria-label={t("newChat.remove", { name: bot.name })} title={t("newChat.remove", { name: bot.name })}
              className="flex size-5 shrink-0 items-center justify-center rounded-full text-ink-tertiary transition-colors hover:bg-ink/[0.08] hover:text-ink motion-reduce:transition-none">
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        <input ref={input} id="to-picker-input" value={query} dir="auto" autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded="true" aria-controls="to-picker-list" aria-autocomplete="list"
          aria-activedescendant={selected >= 0 ? `to-picker-row-${selected}` : undefined}
          onChange={(event) => { setQuery(event.target.value); setCursor(0); }}
          onKeyDown={onKeyDown} placeholder={placeholder}
          className="h-7 min-w-[160px] flex-1 bg-transparent text-[15px] leading-[22px] text-ink placeholder:text-ink-tertiary focus:outline-none" />
      </div>
      {naming && (
        <div style={noDragStyle} className="flex min-h-11 items-center gap-2 border-b border-hairline px-4 py-1.5" data-to-group-name="">
          <label htmlFor="to-picker-group-name" className="shrink-0 text-[15px] leading-[22px] text-ink-tertiary">{t("newChat.groupName")}</label>
          <input id="to-picker-group-name" value={groupName} dir="auto" autoComplete="off" maxLength={80}
            onChange={(event) => setGroupName(event.target.value)} placeholder={t("newChat.groupNamePlaceholder")}
            className="h-7 min-w-0 flex-1 bg-transparent text-[15px] leading-[22px] text-ink placeholder:text-ink-tertiary focus:outline-none" />
        </div>
      )}
      <div id="to-picker-list" role="listbox" style={noDragStyle} aria-label={t("newChat.title")} data-to-picker-list=""
        className={cn("to-picker-list popover-surface absolute start-3 z-20 flex w-[320px] max-w-[calc(100%-24px)] flex-col rounded-xl border border-hairline/50 bg-menu p-1.5 shadow-lg", naming ? "top-[92px]" : "top-12")}>
        <div className="max-h-[min(420px,calc(100vh-160px))] overflow-y-auto [scrollbar-width:thin]">
          {rows.length === 0 && <p className="px-2 py-3 text-center text-[13px] leading-[18px] text-ink-tertiary">
            {query.trim() ? t("newChat.noMatch", { query: query.trim() }) : t("newChat.noneLeft")}
          </p>}
          {rows.map((row, index) => {
            const Icon = row.kind === "action" ? ACTION[row.action].icon : null;
            return (
              <button key={rowKey(row)} id={`to-picker-row-${index}`} type="button" role="option" tabIndex={-1}
                aria-selected={index === selected} ref={index === selected ? highlightedRef : undefined}
                data-to-row={rowKey(row)}
                onMouseDown={(event) => event.preventDefault()} onClick={() => run(row)} onMouseMove={() => setCursor(index)}
                className={cn("flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-start text-[14px] leading-5 text-ink", index === selected && "bg-ink/[0.06]")}>
                {Icon ? <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center text-ink-secondary"><Icon size={16} /></span>
                  : row.kind === "bot" ? <BotAvatar bot={row.bot} size={24} animated={false} />
                    : <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink/[0.08] text-ink-secondary"><Users size={13} /></span>}
                <span dir="auto" className="min-w-0 flex-1 truncate">{row.kind === "action" ? t(ACTION[row.action].label) : row.kind === "bot" ? row.bot.name : row.room.name}</span>
                {row.kind === "room" && <span className="shrink-0 text-[12px] leading-4 text-ink-tertiary">{t("newChat.groupRow")}</span>}
              </button>
            );
          })}
        </div>
        <div aria-hidden="true" className="mt-1 flex items-center gap-3 border-t border-hairline/50 px-2 pt-1.5 text-[12px] leading-4 text-ink-tertiary">
          <span className="flex items-center gap-1"><kbd className="font-sans">Tab</kbd>{t("newChat.hintAdd")}</span>
          <span className="flex items-center gap-1"><kbd className="font-sans">↵</kbd>{t("newChat.hintOpen")}</span>
        </div>
      </div>
      <p data-to-picker-hint="" className="m-auto max-w-[440px] px-6 text-center text-[14px] leading-5 text-ink-tertiary">
        {t(picked.length ? "newChat.hintWrite" : "newChat.hintPick")}
      </p>
      <form data-to-picker-composer="" style={noDragStyle} className="mx-auto w-full max-w-3xl shrink-0 px-4 pb-4"
        onSubmit={(event) => { event.preventDefault(); if (canSend) open(picked, first); }}>
        <div data-look="composer" className="flex items-center gap-2 rounded-[22px] bg-composer px-3 py-1.5">
          <input value={first} dir="auto" autoComplete="off" disabled={!picked.length} aria-label={messageLabel} placeholder={messageLabel}
            onChange={(event) => setFirst(event.target.value)}
            className="composer-field h-9 min-w-0 flex-1 bg-transparent text-[15px] leading-[22px] text-ink placeholder:text-ink-tertiary focus:outline-none disabled:cursor-not-allowed" />
          <button type="submit" disabled={!canSend} aria-label={t("chat.send")} title={t("chat.send")}
            className="flex size-[27px] shrink-0 items-center justify-center rounded-full bg-ink text-app transition-opacity duration-[120ms] disabled:opacity-30 motion-reduce:transition-none">
            <ArrowUp size={15} aria-hidden="true" />
          </button>
        </div>
      </form>
    </main>
  );
}

const rowKey = (row: PickerRow) => (row.kind === "bot" ? row.bot.id : row.kind === "room" ? `room:${row.room.id}` : row.action);
