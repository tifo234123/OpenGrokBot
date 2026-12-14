import { Fragment, use, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { BellDot, Copy, Ellipsis, Flag, MonitorSmartphone, Reply, SmilePlus, TextCursor } from "lucide-react";
import { REACTIONS, type Reaction } from "../../shared/reactions";
import { INTERACTIVE, MESSAGE_ROW, OWN_MENU_MEDIA } from "@/components/MessageActions";
import { Layer } from "@/components/Layer";
import { reducedMotion } from "@/components/MenuMotion";
import { copyColumn, liftCopy, shift, spotlightFit, type Box } from "@/components/spotlight-copy";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { cn } from "@/lib/cn";
import { copyText } from "@/lib/copy-text";
import { t } from "@/lib/i18n";
import { MORE_EMOJI, messageKey, reportLocally, toggleLocalReaction, useLocalReactions, useReportedLocally } from "@/lib/local-message-mock";
import { StreamingReplyContext } from "@/state/live-reply";
import type { Message } from "@/state/store";
import type { StoreRef } from "@/state/store-ref-context";
import { useStoreRef } from "@/state/store-ref";

export const HOLD_FEEDBACK_MS = 280;
export const HOLD_OPEN_MS = 450;
const PRESS_MS = 170;
const ENTER_MS = 270;
export const EXIT_MS = 500;
const SLOP = 8;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const OWN_HANDLING = `${INTERACTIVE}, ${OWN_MENU_MEDIA}`;
const ROW_MENU_BUTTON = '[data-testid="message-actions"] button[aria-haspopup="menu"]';

type Row = { key: string; icon: ReactNode; label: string; meta?: string; onSelect: () => void; disabled?: boolean };

export const onServer = (message: Pick<Message, "id">) => !/^(optimistic|local-turns)-/.test(message.id);

type Props = {
  threadId: string;
  botId: string;
  message: Message;
  text: string;
  side: "user" | "bot";
  canPick: boolean;
  onReply: () => void;
  chips: ReactNode;
  mine: string | null;
  react: (emoji: Reaction) => void;
  labelOf: (emoji: string) => string;
};

function selectionIn(bubble: HTMLElement): boolean {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount || !selection.toString().trim()) return false;
  return selection.getRangeAt(0).intersectsNode(bubble);
}

const contextRows = new Map<HTMLElement, (event: MouseEvent) => void>();

function rowContextMenu(event: MouseEvent) {
  const row = event.target instanceof Element ? event.target.closest<HTMLElement>(`[${MESSAGE_ROW}]`) : null;
  if (row) contextRows.get(row)?.(event);
}

function onRowContextMenu(row: HTMLElement, handler: (event: MouseEvent) => void) {
  if (!contextRows.size) window.addEventListener("contextmenu", rowContextMenu);
  contextRows.set(row, handler);
  return () => {
    contextRows.delete(row);
    if (!contextRows.size) window.removeEventListener("contextmenu", rowContextMenu);
  };
}

function swallowNextClick() {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    stop();
  };
  const stop = () => {
    window.removeEventListener("click", swallow, true);
    window.removeEventListener("pointerdown", stop, true);
  };
  window.addEventListener("click", swallow, true);
  window.addEventListener("pointerdown", stop, true);
  return stop;
}

export function MessageSpotlight({ threadId, botId, message, text, side, canPick, onReply, chips: served, mine, react, labelOf }: Props) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [lifted, setLifted] = useState<HTMLElement | null>(null);
  const [released, setReleased] = useState(false);
  const liftedRef = useRef(lifted);
  liftedRef.current = lifted;
  const streamingRef = useRef(false);
  streamingRef.current = use(StreamingReplyContext);
  const key = messageKey(threadId, message.id);
  const local = useLocalReactions(key);

  useEffect(() => {
    const row = anchorRef.current?.closest<HTMLElement>(`[${MESSAGE_ROW}]`);
    if (!row) return;
    let hold: { x: number; y: number; bubble: HTMLElement; feedback: ReturnType<typeof setTimeout>; open: ReturnType<typeof setTimeout>; press?: Animation } | null = null;
    let keepClicks = () => {};
    const bubbleOf = (target: EventTarget | null) =>
      target instanceof Element && !target.closest(OWN_HANDLING) ? target.closest<HTMLElement>("[data-chat-bubble]") : null;
    const release = () => {
      if (!hold) return;
      clearTimeout(hold.feedback);
      clearTimeout(hold.open);
      delete hold.bubble.dataset.holdArmed;
      const press = hold.press;
      hold = null;
      if (!press) return;
      press.onfinish = () => press.cancel();
      press.reverse();
    };
    const lift = (bubble: HTMLElement) => {
      if (liftedRef.current || streamingRef.current) return false;
      setReleased(false);
      setLifted(bubble);
      return true;
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      if (!event.isPrimary) return release();
      if (event.button !== 0) return;
      const bubble = bubbleOf(event.target);
      if (!bubble) return;
      release();
      bubble.dataset.holdArmed = "";
      const pressed: NonNullable<typeof hold> = {
        x: event.clientX,
        y: event.clientY,
        bubble,
        feedback: setTimeout(() => {
          if (!reducedMotion() && typeof bubble.animate === "function") {
            pressed.press = bubble.animate([{ scale: "1" }, { scale: "0.97" }], { duration: PRESS_MS, easing: "ease-out", fill: "forwards" });
            pressed.press.finished.catch(() => {});
          }
        }, HOLD_FEEDBACK_MS),
        open: setTimeout(() => {
          pressed.press?.cancel();
          delete bubble.dataset.holdArmed;
          hold = null;
          if (!selectionIn(bubble) && lift(bubble)) keepClicks = swallowNextClick();
        }, HOLD_OPEN_MS),
      };
      hold = pressed;
    };
    const move = (event: PointerEvent) => {
      if (hold && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > SLOP) release();
    };
    const context = (event: MouseEvent) => {
      if (liftedRef.current) {
        event.preventDefault();
        return;
      }
      const bubble = bubbleOf(event.target);
      if (!bubble || event.defaultPrevented || streamingRef.current || selectionIn(bubble)) return;
      event.preventDefault();
      release();
      lift(bubble);
    };
    const keyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
      const bubble = row.querySelector<HTMLElement>("[data-chat-bubble]");
      if (!bubble || streamingRef.current) return;
      if (event.target instanceof Element && bubble.contains(event.target) && event.target.closest(OWN_HANDLING)) return;
      event.preventDefault();
      event.stopPropagation();
      lift(bubble);
    };
    row.addEventListener("pointerdown", down);
    row.addEventListener("pointermove", move);
    row.addEventListener("pointerup", release);
    row.addEventListener("pointercancel", release);
    const offContext = onRowContextMenu(row, context);
    row.addEventListener("keydown", keyDown);
    return () => {
      release();
      keepClicks();
      row.removeEventListener("pointerdown", down);
      row.removeEventListener("pointermove", move);
      row.removeEventListener("pointerup", release);
      row.removeEventListener("pointercancel", release);
      offContext();
      row.removeEventListener("keydown", keyDown);
    };
  }, []);

  const settledRef = useRef<HTMLElement | null>(null);
  const settle = (bubble: HTMLElement) => {
    settledRef.current = bubble;
    setLifted(null);
  };
  useEffect(() => {
    const bubble = settledRef.current;
    if (lifted || !bubble) return;
    settledRef.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    focusBubble(bubble);
  }, [lifted]);
  const chips = Boolean(message.reactions?.length) || local.length > 0;
  return (
    <>
      <div ref={anchorRef} hidden />
      {chips && (
        <div data-spotlight-chips="" className={cn("flex flex-wrap gap-1", side === "user" ? "justify-end" : "justify-start")}>
          {served}
          {local.length > 0 && <LocalChips messageKey={key} emoji={local} />}
        </div>
      )}
      {lifted && (
        <Layer modal={!released}>
          <Spotlight bubble={lifted} threadId={threadId} botId={botId} message={message} text={text} side={side} mine={mine} react={react} labelOf={labelOf}
            canReact={canPick && onServer(message)} onReply={onReply} onReleased={() => setReleased(true)} onClosed={() => settle(lifted)} />
        </Layer>
      )}
    </>
  );
}

function focusBubble(bubble: HTMLElement) {
  if (!bubble.hasAttribute("tabindex")) bubble.tabIndex = -1;
  bubble.focus({ preventScroll: true });
}

function LocalChips({ messageKey: key, emoji }: { messageKey: string; emoji: readonly string[] }) {
  const [first] = useState(emoji);
  return (
    <div role="group" aria-label={t("chat.spotlight.localReactions")} className="mt-1 flex flex-wrap gap-1">
      {emoji.map((each) => (
        <button key={each} type="button" aria-pressed="true" data-reaction-chip="" data-device-only="" data-reaction-who={t("chat.spotlight.thisDeviceOnly")}
          aria-label={t("chat.spotlight.localChip", { reaction: each })}
          onClick={() => toggleLocalReaction(key, each)}
          className={cn("flex items-center gap-1 rounded-full border border-dashed border-accent/50 bg-accent/15 px-2 py-0.5 text-[13px] leading-5 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus", !first.includes(each) && "reaction-pop")}>
          <span aria-hidden="true">{each}</span>
          <MonitorSmartphone size={12} aria-hidden="true" className="text-ink-tertiary" />
        </button>
      ))}
    </div>
  );
}

function rowsFor({ bubble, threadId, botId, message, text, onReply, after, settled, reported, dispatch }: {
  bubble: HTMLElement; threadId: string; botId: string; message: Message; text: string; onReply: () => void;
  after: (then: () => void) => () => void; settled: (then: () => void) => () => void; reported: boolean; dispatch: StoreRef["dispatch"];
}): Row[][] {
  const key = messageKey(threadId, message.id);
  const known = onServer(message);
  const rowMenu = bubble.closest(`[${MESSAGE_ROW}]`)?.querySelector<HTMLButtonElement>(ROW_MENU_BUTTON);
  return [
    [
      ...(known ? [{ key: "reply", icon: <Reply aria-hidden="true" />, label: t("chat.reply"), onSelect: after(onReply) }] : []),
      { key: "unread", icon: <BellDot aria-hidden="true" />, label: t("chat.spotlight.markUnread"), onSelect: after(() => dispatch({ type: "markUnread", botId })) },
    ],
    [
      ...(text.trim() ? [{ key: "copy", icon: <Copy aria-hidden="true" />, label: t("chat.spotlight.copy"), onSelect: after(() => { void copyText(text); }) }] : []),
      ...(text.trim() ? [{ key: "select", icon: <TextCursor aria-hidden="true" />, label: t("chat.spotlight.selectText"), onSelect: settled(() => selectBubbleText(bubble)) }] : []),
      ...(known && message.turnId ? [{ key: "request-id", icon: <Copy aria-hidden="true" />, label: t("chat.spotlight.copyRequestId"), onSelect: after(() => { void copyText(message.turnId!); }) }] : []),
    ],
    known ? [
      {
        key: "report",
        icon: <Flag aria-hidden="true" />,
        label: t(reported ? "chat.spotlight.reported" : "chat.spotlight.report"),
        meta: t("chat.spotlight.thisDeviceOnly"),
        disabled: reported,
        onSelect: after(() => {
          reportLocally(key);
          dispatch({ type: "notice", notice: { kind: "note", botName: null, text: t("chat.spotlight.reportedNotice") } });
        }),
      },
    ] : [],
    rowMenu ? [{ key: "more", icon: <Ellipsis aria-hidden="true" />, label: t("chat.spotlight.moreActions"), onSelect: settled(() => rowMenu.click()) }] : [],
  ].filter((group) => group.length > 0);
}

function selectBubbleText(bubble: HTMLElement) {
  focusBubble(bubble);
  window.getSelection()?.selectAllChildren(bubble.querySelector(".chat-text, .chat-md") ?? bubble);
}

function Spotlight({ bubble, threadId, botId, message, text, side, canReact, onReply, onReleased, onClosed, mine, react, labelOf }: {
  bubble: HTMLElement; threadId: string; botId: string; message: Message; text: string; side: "user" | "bot"; canReact: boolean;
  onReply: () => void; onReleased: () => void; onClosed: () => void; mine: string | null; react: (emoji: Reaction) => void; labelOf: (emoji: string) => string;
}) {
  const { dispatch } = useStoreRef();
  const key = messageKey(threadId, message.id);
  const local = useLocalReactions(key);
  const reported = useReportedLocally(key);
  const [leaving, setLeaving] = useState(false);
  const [more, setMore] = useState(false);
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null));
  const leavingRef = useRef(false);
  const final = useRef<Box | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rtl = getComputedStyle(bubble).direction === "rtl";
  const alignLeft = (side === "bot") !== rtl;

  const close = ({ now, later }: { now?: () => void; later?: () => void } = {}) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    const dialog = dialogRef.current;
    now?.();
    if (dialog?.contains(document.activeElement)) {
      if (opener?.isConnected) opener.focus();
      if (dialog.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    }
    onReleased();
    const done = () => {
      onClosed();
      if (later) requestAnimationFrame(later);
    };
    const holder = holderRef.current;
    const from = final.current;
    if (reducedMotion() || !holder || !from) return done();
    setLeaving(true);
    if (typeof holder.animate === "function") {
      const origin = bubble.getBoundingClientRect();
      holder.animate([{ transform: "none" }, { transform: shift(origin, from) }], { duration: EXIT_MS, easing: EASE, fill: "forwards" });
    }
    setTimeout(done, EXIT_MS);
  };
  const after = (now: () => void) => () => close({ now });
  const settled = (later: () => void) => () => close({ later });

  useModalDialog(dialogRef, () => close(), () => !leavingRef.current);

  const arrange = () => {
    const holder = holderRef.current!;
    const menu = menuRef.current!;
    const bar = barRef.current;
    const origin = bubble.getBoundingClientRect();
    const column = copyColumn(origin, (bubble.closest(`[${MESSAGE_ROW}]`) ?? bubble).getBoundingClientRect());
    holder.style.width = `${column.width}px`;
    holder.style.height = "";
    menu.style.maxHeight = "";
    const fit = spotlightFit({
      view: { width: window.innerWidth, height: window.innerHeight },
      originTop: origin.top,
      column,
      copyHeight: holder.scrollHeight,
      bar: bar && { width: bar.offsetWidth, height: bar.offsetHeight },
      menu: { width: menu.offsetWidth, height: menu.offsetHeight },
      alignLeft,
    });
    Object.assign(holder.style, { left: `${column.left}px`, top: `${fit.top}px`, height: `${fit.copy}px` });
    holder.dataset.clipped = String(fit.clipped);
    if (bar) Object.assign(bar.style, { left: `${fit.barLeft}px`, bottom: `${fit.barBottom}px` });
    Object.assign(menu.style, { left: `${fit.menuLeft}px`, top: `${fit.menuTop}px`, maxHeight: `${fit.menuMax}px` });
    final.current = { left: column.left, top: fit.top, width: column.width };
    return origin;
  };

  useLayoutEffect(() => {
    const holder = holderRef.current!;
    const restore = liftCopy(bubble, holder);
    const origin = arrange();
    if (!reducedMotion() && typeof holder.animate === "function") {
      holder.animate(
        [{ transform: shift(origin, final.current!), scale: "0.97" }, { transform: "none", scale: "1" }],
        { duration: ENTER_MS, easing: EASE },
      );
    }
    const resize = () => close();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      restore();
    };
  }, []);

  useEffect(() => {
    const first = barRef.current?.querySelector<HTMLButtonElement>("button[aria-pressed=true]")
      ?? barRef.current?.querySelector<HTMLButtonElement>("button")
      ?? menuRef.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)");
    first?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!more) return;
    arrange();
    barRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [more]);

  const groups = rowsFor({ bubble, threadId, botId, message, text, onReply, after, settled, reported, dispatch });
  const pick = (emoji: Reaction) => {
    if (leavingRef.current) return;
    react(emoji);
    close();
  };
  const pickLocal = (emoji: string) => {
    if (leavingRef.current) return;
    toggleLocalReaction(key, emoji);
    close();
  };

  return (
    <div className="message-spotlight" data-leaving={leaving || undefined} data-side={alignLeft ? "left" : "right"} inert={leaving}
      onContextMenu={(event) => event.preventDefault()}>
      <div className="message-spotlight-backdrop" aria-hidden="true" onClick={() => close()} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t("chat.messageActions")} tabIndex={-1} className="message-spotlight-layer">
        <div ref={holderRef} className="message-spotlight-bubble chat-column" aria-hidden="true" inert />
        {canReact && (
          <div ref={barRef} role="toolbar" aria-label={t("chat.reactions")} onKeyDown={moveAcross}
            className={cn("message-spotlight-bar menu-surface", more && "message-spotlight-bar-more")}>
            {more ? MORE_EMOJI.map((emoji) => (
              <button key={emoji} type="button" aria-pressed={local.includes(emoji)}
                aria-label={t("chat.spotlight.reactWith", { reaction: emoji })} onClick={() => pickLocal(emoji)}>
                <span aria-hidden="true">{emoji}</span>
              </button>
            )) : (
              <>
                {REACTIONS.map((emoji) => (
                  <button key={emoji} type="button" aria-pressed={mine === emoji}
                    aria-label={t("chat.spotlight.reactWith", { reaction: labelOf(emoji) })} title={labelOf(emoji)} onClick={() => pick(emoji)}>
                    <span aria-hidden="true">{emoji}</span>
                  </button>
                ))}
                <button type="button" className="message-spotlight-more" aria-label={t("chat.spotlight.moreEmoji")} title={t("chat.spotlight.moreEmoji")}
                  onClick={() => setMore(true)}>
                  <SmilePlus size={18} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        )}
        <div ref={menuRef} role="menu" aria-label={t("chat.messageActions")} onKeyDown={moveDown} className="message-spotlight-menu menu-surface">
          {groups.map((group, index) => (
            <Fragment key={group[0]!.key}>
              {index > 0 && <div role="separator" className="message-spotlight-separator" />}
              {group.map((row) => (
                <button key={row.key} type="button" role="menuitem" disabled={row.disabled} onClick={row.onSelect} className="message-spotlight-row">
                  <span className="message-spotlight-icon">{row.icon}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="message-spotlight-label">{row.label}</span>
                    {row.meta && <span className="message-spotlight-meta">{row.meta}</span>}
                  </span>
                </button>
              ))}
            </Fragment>
          ))}
        </div>
        <button type="button" className="sr-only" onClick={() => close()}>{t("chat.spotlight.close")}</button>
      </div>
    </div>
  );
}

function moveAmong(event: KeyboardEvent<HTMLElement>, selector: string, back: string[], forward: string[]) {
  const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(selector)];
  const index = items.indexOf(document.activeElement as HTMLButtonElement);
  const next = forward.includes(event.key) ? index + 1 : back.includes(event.key) ? index - 1
    : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : null;
  if (next === null || !items.length) return;
  event.preventDefault();
  items[(next + items.length) % items.length]?.focus();
}

function moveAcross(event: KeyboardEvent<HTMLDivElement>) {
  const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
  moveAmong(event, "button", [rtl ? "ArrowRight" : "ArrowLeft"], [rtl ? "ArrowLeft" : "ArrowRight"]);
}

function moveDown(event: KeyboardEvent<HTMLDivElement>) {
  moveAmong(event, "[role=menuitem]:not(:disabled)", ["ArrowUp"], ["ArrowDown"]);
}
