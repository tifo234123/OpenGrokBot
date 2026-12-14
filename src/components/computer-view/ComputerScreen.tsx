import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import {
  ArrowDownUp, Check, ChevronLeft, CircleHelp, ClipboardList, ClipboardPaste, Copy, Crosshair, Ellipsis, Eye, Hand, Keyboard,
  ListTree, Loader2, MousePointer2, MousePointerClick, Send, X,
} from "lucide-react";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { BotAvatar, type BotAvatarProps } from "../Avatar";
import { MENU_ICON, MENU_ROW, MENU_SEPARATOR, MENU_SHEET } from "../menu-recipe";
import { useMenuMotion } from "../MenuMotion";
import { useCaptionChrome, useDesktopCapabilities } from "../DesktopCapabilities";

export type ClipboardOutcome = "copied" | "empty" | "pasted" | "viewOnly" | "failed";

/** What the person can do once they hold the bot's computer. Clipboard calls run only from a click on their button. */
export interface ComputerControls {
  ready: boolean;
  type(text: string): void;
  copyToDevice(): Promise<ClipboardOutcome>;
  pasteFromDevice(): Promise<ClipboardOutcome>;
  /** Gives the keyboard back to the desktop after a menu took it. */
  focusDesktop(): void;
  /** False where nothing on this device can drive trackpad mode, so it is not offered. */
  trackpadAvailable: boolean;
  trackpad: boolean;
  onTrackpadChange(on: boolean): void;
  onRecentre(): void;
  /** A short line shown above the buttons, such as why trackpad mode turned itself off. */
  notice: string | null;
  onHandBack(): void;
  handBackBusy: boolean;
  /** Present while the bot waits on the person. Answering it is a separate act from handing control back. */
  answer?: { run(): void; busy: boolean };
}

const OUTCOME_KEY: Record<ClipboardOutcome, LocaleKey> = {
  copied: "computerView.clipboard.copied",
  empty: "computerView.clipboard.empty",
  pasted: "computerView.clipboard.pasted",
  viewOnly: "computerView.clipboard.viewOnly",
  failed: "computerView.clipboard.failed",
};
const NOTICE_MS = 2400;

/** The bot's computer as a page of its own: watching first, then, with `controls`, the person driving it. */
export function ComputerScreen({ bot, name, status, backLabel, onBack, backRef, stage, stageRef, controls, onTakeControl, takeRef, takeDisabled, takePending, error }: {
  bot?: BotAvatarProps["bot"];
  name: string;
  status: string;
  backLabel: string;
  onBack: () => void;
  backRef?: RefObject<HTMLButtonElement | null>;
  stage: ReactNode;
  stageRef?: RefObject<HTMLDivElement | null>;
  controls?: ComputerControls;
  onTakeControl?: () => void;
  takeRef?: RefObject<HTMLButtonElement | null>;
  takeDisabled?: boolean;
  takePending?: boolean;
  error?: string | null;
}) {
  const { dragProps, noDragStyle } = useCaptionChrome();
  const macInset = useDesktopCapabilities().capabilities.windowChrome === "mac-inset";
  const [helpOpen, setHelpOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [clipboardOpen, setClipboardOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [notice, setNotice] = useState<ClipboardOutcome | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const runClipboard = async (action: () => Promise<ClipboardOutcome>) => {
    setMenuOpen(false);
    setClipboardOpen(false);
    controls?.focusDesktop();
    setNotice(await action());
  };
  const noticeLine = notice ? t(OUTCOME_KEY[notice]) : controls?.notice ?? null;
  const busy = Boolean(controls && (controls.handBackBusy || controls.answer?.busy));

  return (
    <>
      <header {...dragProps} className={cn("grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pb-2 pt-3", macInset && "pl-[86px]")}>
        <button ref={backRef} type="button" style={noDragStyle} onClick={onBack} aria-label={backLabel} title={backLabel} data-computer-back className="computer-glass computer-round-button justify-self-start">
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <div className="flex min-w-0 items-center gap-2">
          {bot && <BotAvatar bot={bot} size={24} animated={false} />}
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[17px] font-semibold leading-[22px]">{name}</span>
            <span data-computer-status className="truncate text-[12px] leading-4 text-[var(--computer-text-secondary)]">{status}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 justify-self-end" style={noDragStyle}>
          <button type="button" onClick={() => setHelpOpen(true)} aria-label={t("computerView.help.title")} title={t("computerView.help.title")} data-computer-help-button className="computer-glass computer-round-button">
            <span aria-hidden="true" className="text-[20px] leading-none">?</span>
          </button>
          {controls && (
            <PopupMenu name="actions" side="below-end" label={t("computerView.actions")} open={menuOpen} onOpenChange={setMenuOpen} icon={<Ellipsis size={22} aria-hidden="true" />}>
              <MenuRow Icon={Keyboard} label={t("computerView.keyboard")} onClick={() => { setMenuOpen(false); setTyping(true); }} />
              <MenuRow Icon={Copy} label={t("computerView.clipboard.copy")} onClick={() => void runClipboard(controls.copyToDevice)} />
              <MenuRow Icon={ClipboardPaste} label={t("computerView.clipboard.paste")} onClick={() => void runClipboard(controls.pasteFromDevice)} />
              {controls.trackpadAvailable && (
                <>
                  <div role="separator" className={MENU_SEPARATOR} />
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={controls.trackpad}
                    data-computer-trackpad-toggle
                    className={MENU_ROW}
                    onClick={() => { setMenuOpen(false); controls.focusDesktop(); controls.onTrackpadChange(!controls.trackpad); }}
                  >
                    <MousePointer2 size={16} className={MENU_ICON} aria-hidden="true" />
                    <span className="flex-1">{t("computerView.trackpad")}</span>
                    {controls.trackpad && <Check size={16} className={MENU_ICON} aria-hidden="true" />}
                  </button>
                  {controls.trackpad && (
                    <MenuRow Icon={Crosshair} label={t("computerView.recentre")} marker="recentre" onClick={() => { setMenuOpen(false); controls.focusDesktop(); controls.onRecentre(); }} />
                  )}
                </>
              )}
              <div role="separator" className={MENU_SEPARATOR} />
              <MenuRow Icon={CircleHelp} label={t("computerView.help.title")} onClick={() => { setMenuOpen(false); setHelpOpen(true); }} />
            </PopupMenu>
          )}
        </div>
      </header>
      {error && <div role="alert" className="mx-4 shrink-0 rounded-2xl bg-danger/20 px-3 py-2 text-[13px] text-[var(--computer-text)]">{error}</div>}
      <main className="flex min-h-0 flex-1 items-center justify-center">
        <div ref={stageRef} className="computer-stage" data-computer-stage>{stage}</div>
      </main>
      <footer className="relative flex min-h-[76px] shrink-0 items-center justify-between gap-3 px-6 pb-5 pt-2">
        {controls ? (
          <>
            <PopupMenu name="clipboard" side="above-start" size="small" label={t("computerView.clipboard")} open={clipboardOpen} onOpenChange={setClipboardOpen} icon={<ClipboardList size={18} aria-hidden="true" />}>
              <MenuRow Icon={Copy} label={t("computerView.clipboard.copy")} onClick={() => void runClipboard(controls.copyToDevice)} />
              <MenuRow Icon={ClipboardPaste} label={t("computerView.clipboard.paste")} onClick={() => void runClipboard(controls.pasteFromDevice)} />
            </PopupMenu>
            <div className="flex min-w-0 items-center gap-2">
              {controls.answer ? (
                <>
                  <button type="button" data-computer-hand-back onClick={controls.onHandBack} disabled={busy} aria-label={t("computer.handBack")} title={t("computer.handBack")} className="computer-glass computer-round-button" data-size="small">
                    {controls.handBackBusy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Hand size={16} aria-hidden="true" />}
                  </button>
                  <button type="button" data-computer-answer onClick={controls.answer.run} disabled={busy} className="computer-glass computer-pill min-w-0">
                    {controls.answer.busy ? <Loader2 size={16} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Check size={16} className="shrink-0" aria-hidden="true" />}
                    <span className="truncate">{t("computerView.answer", { name })}</span>
                  </button>
                </>
              ) : (
                <button type="button" data-computer-done onClick={controls.onHandBack} disabled={busy} className="computer-glass computer-pill">
                  {controls.handBackBusy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Hand size={16} aria-hidden="true" />}
                  {t("computerView.done")}
                </button>
              )}
            </div>
            <button
              type="button"
              data-computer-keyboard
              aria-pressed={typing}
              aria-label={t("computerView.keyboard")}
              title={t("computerView.keyboard")}
              onClick={() => setTyping((open) => !open)}
              className="computer-glass computer-round-button"
              data-size="small"
            >
              <Keyboard size={18} aria-hidden="true" />
            </button>
            {typing && <TypeBar ready={controls.ready} onType={controls.type} onClose={() => setTyping(false)} />}
            {noticeLine && (
              <div role="status" data-computer-notice className="computer-glass pointer-events-none absolute bottom-full left-1/2 mb-2 max-w-[calc(100%-32px)] -translate-x-1/2 rounded-2xl px-4 py-2 text-center text-[13px]">
                {noticeLine}
              </div>
            )}
          </>
        ) : onTakeControl ? (
          <button ref={takeRef} type="button" data-computer-take-control onClick={onTakeControl} disabled={takeDisabled} title={t("computer.takeControlTitle")} className="computer-glass computer-pill ml-auto">
            {takePending && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {t("computer.takeControl")}
          </button>
        ) : null}
      </footer>
      {helpOpen && <ComputerHelp name={name} trackpad={controls?.trackpadAvailable ?? true} onClose={() => setHelpOpen(false)} />}
    </>
  );
}

/** The boot state: the desktop is still coming up. The desktop then replaces it at once, with no reveal. */
export function ComputerStarting() {
  return (
    <div role="status" data-computer-starting className="absolute inset-0 flex items-center justify-center gap-2.5 text-[15px] text-[var(--computer-text)]">
      <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
      {t("computerView.starting")}
    </div>
  );
}

const MENU_ITEMS = '[role="menuitem"], [role="menuitemcheckbox"]';

/** A round button and the menu it opens, as one dismiss root: the button closes its own menu, Escape closes it from
 * anywhere inside and puts focus back on the button, and the arrow keys walk the rows. */
function PopupMenu({ name, side, size, label, open, onOpenChange, icon, children }: {
  name: "actions" | "clipboard";
  side: "below-end" | "above-start";
  size?: "small";
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const motion = useMenuMotion(open);
  usePopoverDismiss(open, root, () => onOpenChange(false));
  const rows = () => Array.from(menu.current?.querySelectorAll<HTMLElement>(MENU_ITEMS) ?? []);
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>(MENU_ITEMS)?.focus();
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onOpenChange(false);
      trigger.current?.focus();
      return;
    }
    const all = rows();
    const current = all.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "ArrowDown" ? (current + 1) % all.length
      : event.key === "ArrowUp" ? (current <= 0 ? all.length - 1 : current - 1)
        : event.key === "Home" ? 0
          : event.key === "End" ? all.length - 1
            : null;
    if (next === null || !all.length) return;
    event.preventDefault();
    event.stopPropagation();
    all[next]!.focus();
  };

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        {...{ [`data-computer-${name}`]: "" }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={label}
        onClick={() => onOpenChange(!open)}
        className="computer-glass computer-round-button"
        data-size={size}
      >
        {icon}
      </button>
      {motion.shown && (
        <div ref={menu} id={menuId} role="menu" aria-label={label} {...{ [`data-computer-${name}-menu`]: "" }} data-side={side} className={cn(MENU_SHEET, "computer-menu text-ink", motion.className)}>
          {children}
        </div>
      )}
    </div>
  );
}

function MenuRow({ Icon, label, marker, onClick }: { Icon: typeof Eye; label: string; marker?: string; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" {...(marker ? { [`data-computer-${marker}`]: "" } : {})} className={MENU_ROW} onClick={onClick}>
      <Icon size={16} className={MENU_ICON} aria-hidden="true" />{label}
    </button>
  );
}

function TypeBar({ ready, onType, onClose }: { ready: boolean; onType: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  return (
    <form
      data-computer-type-bar
      className="computer-glass absolute bottom-full left-1/2 mb-2 flex w-[min(420px,calc(100%-48px))] -translate-x-1/2 items-center gap-1 rounded-full p-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || !text) return;
        onType(text);
        setText("");
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
    >
      <input
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={4096}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder={t("desktopViewer.text")}
        aria-label={t("desktopViewer.text")}
        className="min-w-0 flex-1 bg-transparent px-3 text-[15px] text-[var(--computer-text)] outline-none placeholder:text-[var(--computer-text-tertiary)]"
      />
      <button type="submit" disabled={!ready || !text} aria-label={t("desktopViewer.send")} title={t("desktopViewer.send")} className="computer-glass computer-round-button" data-size="small">
        <Send size={16} aria-hidden="true" />
      </button>
    </form>
  );
}

const HELP_GROUPS: { heading: LocaleKey; rows: { Icon: typeof Eye; title: LocaleKey; body: LocaleKey }[] }[] = [
  {
    heading: "computerView.help.gettingAround",
    rows: [
      { Icon: Eye, title: "computer.takeControl", body: "computerView.help.take" },
      { Icon: ArrowDownUp, title: "computerView.help.scrollTitle", body: "computerView.help.scroll" },
      { Icon: MousePointerClick, title: "computerView.help.clickTitle", body: "computerView.help.click" },
      { Icon: ListTree, title: "computerView.help.rightClickTitle", body: "computerView.help.rightClick" },
    ],
  },
  {
    heading: "computerView.help.typingAndClipboard",
    rows: [
      { Icon: Keyboard, title: "computerView.help.typeTitle", body: "computerView.help.type" },
      { Icon: ClipboardList, title: "computerView.help.copyTitle", body: "computerView.help.copy" },
    ],
  },
  {
    heading: "computerView.help.pointerEasier",
    rows: [{ Icon: MousePointer2, title: "computerView.trackpad", body: "computerView.help.trackpad" }],
  },
  {
    heading: "computerView.help.givingBack",
    rows: [
      { Icon: Hand, title: "computerView.done", body: "computerView.help.done" },
      { Icon: Check, title: "computerView.help.answerTitle", body: "computerView.help.answer" },
    ],
  },
];

function ComputerHelp({ name, trackpad, onClose }: { name: string; trackpad: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  const title = t("computerView.help.title");
  const groups = trackpad ? HELP_GROUPS : HELP_GROUPS.filter((group) => group.heading !== "computerView.help.pointerEasier");
  return (
    <div className="ui-scrim absolute inset-0 z-10 flex items-end justify-center px-4 pb-4 pt-[72px] motion-reduce:animate-none sm:items-center" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-computer-help className="ui-modal computer-help animate-pop-in text-ink motion-reduce:animate-none">
        <div className="relative flex shrink-0 items-center justify-center px-5 pb-3 pt-5">
          <button type="button" onClick={onClose} aria-label={t("common.close")} title={t("common.close")} className="absolute left-4 top-3.5 flex size-9 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.06] focus-visible:outline-2 focus-visible:outline-focus">
            <X size={20} aria-hidden="true" />
          </button>
          <h2 className="text-[17px] font-semibold">{title}</h2>
        </div>
        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-5 pb-6 pt-2">
          {groups.map((group) => (
            <section key={group.heading} aria-label={t(group.heading)}>
              <h3 className="mb-2 px-3 text-[14px] text-ink-tertiary">{t(group.heading)}</h3>
              <div className="rounded-xl border border-hairline/50 bg-ink/[0.04]">
                {group.rows.map(({ Icon, title: rowTitle, body }, index) => (
                  <div key={rowTitle} className="flex gap-3 ps-4">
                    <Icon size={18} className="mt-4 shrink-0 text-ink-secondary" aria-hidden="true" />
                    <div className={cn("min-w-0 flex-1 py-3.5 pe-4", index > 0 && "border-t border-hairline/50")}>
                      <div className="text-[16px] leading-[22px]">{t(rowTitle, { name })}</div>
                      <p className="mt-0.5 text-[14px] leading-5 text-ink-secondary">{t(body, { name })}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
