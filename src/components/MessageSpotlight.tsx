import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { BellDot, Copy, Ellipsis, Flag, MonitorSmartphone, Reply, SmilePlus, TextCursor } from "lucide-react";
import { REACTIONS, type Reaction } from "../../shared/reactions";
import { INTERACTIVE, MESSAGE_ROW, OWN_MENU_MEDIA } from "@/components/MessageActions";
import { Layer } from "@/components/Layer";
import { reducedMotion } from "@/components/MenuMotion";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { cn } from "@/lib/cn";
import { copyText } from "@/lib/copy-text";
import { t } from "@/lib/i18n";
import { MORE_EMOJI, messageKey, reportLocally, toggleLocalReaction, useLocalReactions, useReportedLocally } from "@/lib/local-message-mock";
import type { Message } from "@/state/store";
import type { StoreRef } from "@/state/store-ref-context";
import { useStoreRef } from "@/state/store-ref";

export const HOLD_FEEDBACK_MS = 280;
export const HOLD_OPEN_MS = 450;
const PRESS_MS = 170;
const ENTER_MS = 270;
export const EXIT_MS = 500;
const SLOP = 8;
const EDGE = 12;
const GAP = 8;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const OWN_HANDLING = `${INTERACTIVE}, ${OWN_MENU_MEDIA}`;
const ROW_MENU_BUTTON = '[data-testid="message-actions"] button[aria-haspopup="menu"]';

type Row = { key: string; icon: ReactNode; label: string; meta?: string; onSelect: () => void; disabled?: boolean };

/** Whether the server knows this message: not an optimistic send, nor a call's local transcript line it has not stored. */
export const onServer = (message: Pick<Message, "id">) => !/^(optimistic|local-turns)-/.test(message.id);

type Props = {
  threadId: string;
  botId: string;
  message: Message;
  text: string;
  side: "user" | "bot";
  /** Whether the lifted message offers the quick reactions. */
  canPick: boolean;
  onReply: () => void;
  /** The row's server-backed reaction chips, drawn beside this browser's own. */
  chips: ReactNode;
  mine: string | null;
  react: (emoji: Reaction) => void;
  labelOf: (emoji: string) => string;
};

const selectedText = () => window.getSelection()?.toString().trim() ?? "";

/** Simple mode's long-press, right-click and context-menu-key overlay for one message row, and the row's chips. */
export function MessageSpotlight({ threadId, botId, message, text, side, canPick, onReply, chips: served, mine, react, labelOf }: Props) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [lifted, setLifted] = useState<HTMLElement | null>(null);
  const liftedRef = useRef(lifted);
  liftedRef.current = lifted;
  const key = messageKey(threadId, message.id);
  const local = useLocalReactions(key);

  useEffect(() => {
    const row = anchorRef.current?.closest<HTMLElement>(`[${MESSAGE_ROW}]`);
    if (!row) return;
    let hold: { x: number; y: number; bubble: HTMLElement; feedback: ReturnType<typeof setTimeout>; open: ReturnType<typeof setTimeout>; press?: Animation } | null = null;
    const bubbleOf = (target: EventTarget | null) =>
      target instanceof Element && !target.closest(OWN_HANDLING) ? target.closest<HTMLElement>("[data-chat-bubble]") : null;
    const release = () => {
      if (!hold) return;
      clearTimeout(hold.feedback);
      clearTimeout(hold.open);
      if (hold.press && hold.press.playState !== "finished") hold.press.reverse();
      else hold.press?.cancel();
      hold = null;
    };
    const lift = (bubble: HTMLElement) => { if (!liftedRef.current) setLifted(bubble); };
    const down = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || event.button !== 0 || !event.isPrimary) return;
      const bubble = bubbleOf(event.target);
      if (!bubble) return;
      release();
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
          hold = null;
          if (!selectedText()) lift(bubble);
        }, HOLD_OPEN_MS),
      };
      hold = pressed;
    };
    const move = (event: PointerEvent) => {
      if (hold && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > SLOP) release();
    };
    const context = (event: MouseEvent) => {
      if (!(event.target instanceof Node) || !row.contains(event.target)) return;
      if (liftedRef.current) {
        event.preventDefault();
        return;
      }
      const bubble = bubbleOf(event.target);
      if (!bubble || event.defaultPrevented || selectedText()) return;
      event.preventDefault();
      release();
      lift(bubble);
    };
    const keyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
      const bubble = row.querySelector<HTMLElement>("[data-chat-bubble]");
      if (!bubble) return;
      event.preventDefault();
      event.stopPropagation();
      lift(bubble);
    };
    row.addEventListener("pointerdown", down);
    row.addEventListener("pointermove", move);
    row.addEventListener("pointerup", release);
    row.addEventListener("pointercancel", release);
    window.addEventListener("contextmenu", context);
    row.addEventListener("keydown", keyDown);
    return () => {
      release();
      row.removeEventListener("pointerdown", down);
      row.removeEventListener("pointermove", move);
      row.removeEventListener("pointerup", release);
      row.removeEventListener("pointercancel", release);
      window.removeEventListener("contextmenu", context);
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
    if (!bubble.hasAttribute("tabindex")) bubble.tabIndex = -1;
    bubble.focus({ preventScroll: true });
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
        <Layer modal>
          <Spotlight bubble={lifted} threadId={threadId} botId={botId} message={message} text={text} side={side} mine={mine} react={react} labelOf={labelOf}
            canReact={canPick && onServer(message)} onReply={onReply} onClosed={() => settle(lifted)} />
        </Layer>
      )}
    </>
  );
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

type Box = { left: number; top: number; width: number };

function rowsFor({ bubble, threadId, botId, message, text, onReply, after, reported, dispatch }: {
  bubble: HTMLElement; threadId: string; botId: string; message: Message; text: string; onReply: () => void;
  after: (then: () => void) => () => void; reported: boolean; dispatch: StoreRef["dispatch"];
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
      ...(text.trim() ? [{ key: "select", icon: <TextCursor aria-hidden="true" />, label: t("chat.spotlight.selectText"), onSelect: after(() => selectBubbleText(bubble)) }] : []),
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
    rowMenu ? [{ key: "more", icon: <Ellipsis aria-hidden="true" />, label: t("chat.spotlight.moreActions"), onSelect: after(() => rowMenu.click()) }] : [],
  ].filter((group) => group.length > 0);
}

function selectBubbleText(bubble: HTMLElement) {
  window.getSelection()?.selectAllChildren(bubble.querySelector(".chat-text, .chat-md") ?? bubble);
}

function Spotlight({ bubble, threadId, botId, message, text, side, canReact, onReply, onClosed, mine, react, labelOf }: {
  bubble: HTMLElement; threadId: string; botId: string; message: Message; text: string; side: "user" | "bot";
  canReact: boolean; onReply: () => void; onClosed: () => void; mine: string | null; react: (emoji: Reaction) => void; labelOf: (emoji: string) => string;
}) {
  const { dispatch } = useStoreRef();
  const key = messageKey(threadId, message.id);
  const local = useLocalReactions(key);
  const reported = useReportedLocally(key);
  const [leaving, setLeaving] = useState(false);
  const [more, setMore] = useState(false);
  const leavingRef = useRef(false);
  const final = useRef<Box | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rtl = getComputedStyle(bubble).direction === "rtl";
  const alignLeft = (side === "bot") !== rtl;

  const close = (then?: () => void) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    const done = () => {
      onClosed();
      if (then) requestAnimationFrame(then);
    };
    const holder = holderRef.current;
    const from = final.current;
    if (reducedMotion() || !holder || !from || typeof holder.animate !== "function") return done();
    setLeaving(true);
    const origin = bubble.getBoundingClientRect();
    holder.animate(
      [box(from), box({ left: origin.left, top: origin.top, width: origin.width })],
      { duration: EXIT_MS, easing: EASE, fill: "forwards" },
    );
    setTimeout(done, EXIT_MS);
  };
  const after = (then: () => void) => () => close(then);

  useModalDialog(dialogRef, () => close());

  useLayoutEffect(() => {
    const holder = holderRef.current!;
    const menu = menuRef.current!;
    const bar = barRef.current;
    const clone = bubble.cloneNode(true) as HTMLElement;
    for (const node of [clone, ...clone.querySelectorAll("[id]")]) node.removeAttribute("id");
    copyCanvases(bubble, clone);
    carryScope(bubble, holder, dialogRef.current?.parentElement);
    clone.style.cssText = "max-width:none;width:100%;margin:0;scale:none;visibility:visible";
    holder.replaceChildren(clone);
    const hidden = bubble.style.visibility;
    bubble.style.visibility = "hidden";

    const origin = bubble.getBoundingClientRect();
    const row = (bubble.closest(`[${MESSAGE_ROW}]`) ?? bubble).getBoundingClientRect();
    const width = Math.max(origin.width, row.width);
    const left = Math.min(origin.left, row.left);
    holder.style.width = `${width}px`;
    const view = window.innerHeight;
    const barSpace = bar ? bar.offsetHeight + GAP : 0;
    const menuSpace = menu.offsetHeight + GAP;
    const height = Math.min(holder.scrollHeight, Math.max(view - 2 * EDGE - barSpace - menuSpace, 72));
    const lowest = view - EDGE - menuSpace - height;
    const top = Math.max(EDGE + barSpace, Math.min(origin.top, lowest));
    holder.style.height = `${height}px`;
    holder.dataset.clipped = holder.scrollHeight > height + 1 ? "true" : "false";
    Object.assign(holder.style, { left: `${left}px`, top: `${top}px` });
    const place = (element: HTMLElement) => {
      const x = alignLeft ? left : left + width - element.offsetWidth;
      element.style.left = `${Math.max(EDGE, Math.min(x, window.innerWidth - EDGE - element.offsetWidth))}px`;
    };
    if (bar) {
      bar.style.bottom = `${view - top + GAP}px`;
      place(bar);
    }
    menu.style.top = `${top + height + GAP}px`;
    place(menu);
    final.current = { left, top, width };
    if (!reducedMotion() && typeof holder.animate === "function") {
      holder.animate(
        [{ ...box({ left: origin.left, top: origin.top, width: origin.width }), scale: "0.97" }, { ...box(final.current), scale: "1" }],
        { duration: ENTER_MS, easing: EASE },
      );
    }
    const resize = () => close();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      bubble.style.visibility = hidden;
    };
  }, []);

  useEffect(() => {
    const first = barRef.current?.querySelector<HTMLButtonElement>("button[aria-pressed=true]")
      ?? barRef.current?.querySelector<HTMLButtonElement>("button")
      ?? menuRef.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)");
    first?.focus();
  }, []);

  useLayoutEffect(() => {
    const bar = barRef.current;
    const holder = final.current;
    if (!bar || !holder) return;
    const x = alignLeft ? holder.left : holder.left + holder.width - bar.offsetWidth;
    bar.style.left = `${Math.max(EDGE, Math.min(x, window.innerWidth - EDGE - bar.offsetWidth))}px`;
    if (more) bar.querySelector<HTMLButtonElement>("button")?.focus();
  }, [more]);

  const groups = rowsFor({ bubble, threadId, botId, message, text, onReply, after, reported, dispatch });
  const pick = (emoji: Reaction) => {
    react(emoji);
    close();
  };
  const pickLocal = (emoji: string) => {
    toggleLocalReaction(key, emoji);
    close();
  };

  return (
    <div className="message-spotlight" data-leaving={leaving || undefined} data-side={alignLeft ? "left" : "right"}>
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
                    <span className="truncate">{row.label}</span>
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

/** The lifted copy sits outside the chat: it takes the chat's custom properties and data attributes, and the pixels of
 * its canvases, which cloneNode leaves blank. */
function carryScope(bubble: HTMLElement, holder: HTMLElement, root: HTMLElement | null | undefined) {
  const computed = getComputedStyle(bubble);
  for (let index = 0; index < computed.length; index++) {
    const name = computed[index]!;
    if (name.startsWith("--")) root?.style.setProperty(name, computed.getPropertyValue(name));
  }
  const scope = bubble.closest<HTMLElement>("[data-simple-rows], .chat-column");
  for (const attribute of scope?.attributes ?? []) {
    if (attribute.name.startsWith("data-")) holder.setAttribute(attribute.name, attribute.value);
  }
  const look = bubble.closest<HTMLElement>(`[${MESSAGE_ROW}]`)?.dataset.look;
  if (look) holder.dataset.look = look;
}

function copyCanvases(from: HTMLElement, to: HTMLElement) {
  const sources = from.querySelectorAll("canvas");
  to.querySelectorAll("canvas").forEach((canvas, index) => {
    const source = sources[index];
    if (!source) return;
    try {
      canvas.getContext("2d")?.drawImage(source, 0, 0);
    } catch {
      // A canvas drawn from another origin is tainted and cannot be read; its copy stays blank.
    }
  });
}

function box({ left, top, width }: Box): Keyframe {
  return { left: `${left}px`, top: `${top}px`, width: `${width}px` };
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
