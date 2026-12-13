import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  ArrowDownUp, Check, ChevronLeft, ClipboardList, ClipboardPaste, Copy, Crosshair, Ellipsis, Eye, Hand, Keyboard,
  ListTree, Loader2, MousePointer2, MousePointerClick, Send, X,
} from "lucide-react";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { BotAvatar, type BotAvatarProps } from "../Avatar";
import { useMenuMotion } from "../MenuMotion";
import { useCaptionChrome, useDesktopCapabilities } from "../DesktopCapabilities";

export type ClipboardOutcome = "copied" | "empty" | "pasted" | "failed";

/** What the person can do once they hold the bot's computer. Clipboard calls run only from a click on their button. */
export interface ComputerControls {
  ready: boolean;
  type(text: string): void;
  copyToDevice(): Promise<ClipboardOutcome>;
  pasteFromDevice(): Promise<ClipboardOutcome>;
  trackpad: boolean;
  onTrackpadChange(on: boolean): void;
  onRecentre(): void;
  onDone(): void;
  doneBusy: boolean;
}

const OUTCOME_KEY: Record<ClipboardOutcome, LocaleKey> = {
  copied: "computerView.clipboard.copied",
  empty: "computerView.clipboard.empty",
  pasted: "computerView.clipboard.pasted",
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
    setNotice(await action());
  };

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
            <ActionsMenu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              controls={controls}
              onKeyboard={() => { setMenuOpen(false); setTyping(true); }}
              onCopy={() => void runClipboard(controls.copyToDevice)}
              onPaste={() => void runClipboard(controls.pasteFromDevice)}
              onHelp={() => { setMenuOpen(false); setHelpOpen(true); }}
            />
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
            <div className="relative">
              <button
                type="button"
                data-computer-clipboard
                aria-haspopup="menu"
                aria-expanded={clipboardOpen}
                aria-label={t("computerView.clipboard")}
                title={t("computerView.clipboard")}
                onClick={() => setClipboardOpen((open) => !open)}
                className="computer-glass computer-round-button"
                data-size="small"
              >
                <ClipboardList size={18} aria-hidden="true" />
              </button>
              {clipboardOpen && (
                <ClipboardMenu
                  onClose={() => setClipboardOpen(false)}
                  onCopy={() => void runClipboard(controls.copyToDevice)}
                  onPaste={() => void runClipboard(controls.pasteFromDevice)}
                />
              )}
            </div>
            <button type="button" data-computer-done onClick={controls.onDone} disabled={controls.doneBusy} className="computer-glass computer-pill">
              {controls.doneBusy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Hand size={16} aria-hidden="true" />}
              {t("computerView.done")}
            </button>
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
            {notice && (
              <div role="status" className="computer-glass pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-[13px]">
                {t(OUTCOME_KEY[notice])}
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
      {helpOpen && <ComputerHelp name={name} onClose={() => setHelpOpen(false)} />}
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

function ActionsMenu({ open, onOpenChange, controls, onKeyboard, onCopy, onPaste, onHelp }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  controls: ComputerControls;
  onKeyboard: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onHelp: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const motion = useMenuMotion(open);
  usePopoverDismiss(open, root, () => onOpenChange(false));
  return (
    <div ref={root} className="relative" onKeyDown={(event) => { if (event.key === "Escape" && open) event.stopPropagation(); }}>
      <button
        type="button"
        data-computer-actions
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("computerView.actions")}
        title={t("computerView.actions")}
        onClick={() => onOpenChange(!open)}
        className="computer-glass computer-round-button"
      >
        <Ellipsis size={22} aria-hidden="true" />
      </button>
      {motion.shown && (
        <div role="menu" aria-label={t("computerView.actions")} data-computer-actions-menu className={cn("computer-glass computer-menu", motion.className)}>
          <button type="button" role="menuitem" className="computer-menu-row" onClick={onKeyboard}>
            <Keyboard size={18} aria-hidden="true" />{t("computerView.keyboard")}
          </button>
          <button type="button" role="menuitem" className="computer-menu-row" onClick={onCopy}>
            <Copy size={18} aria-hidden="true" />{t("computerView.clipboard.copy")}
          </button>
          <button type="button" role="menuitem" className="computer-menu-row" onClick={onPaste}>
            <ClipboardPaste size={18} aria-hidden="true" />{t("computerView.clipboard.paste")}
          </button>
          <div role="separator" className="computer-menu-separator" />
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={controls.trackpad}
            data-computer-trackpad-toggle
            className="computer-menu-row"
            onClick={() => { controls.onTrackpadChange(!controls.trackpad); onOpenChange(false); }}
          >
            <MousePointer2 size={18} aria-hidden="true" />
            <span className="flex-1">{t("computerView.trackpad")}</span>
            {controls.trackpad && <Check size={18} aria-hidden="true" />}
          </button>
          {controls.trackpad && (
            <button type="button" role="menuitem" data-computer-recentre className="computer-menu-row" onClick={() => { controls.onRecentre(); onOpenChange(false); }}>
              <Crosshair size={18} aria-hidden="true" />{t("computerView.recentre")}
            </button>
          )}
          <div role="separator" className="computer-menu-separator" />
          <button type="button" role="menuitem" className="computer-menu-row" onClick={onHelp}>
            <span aria-hidden="true" className="w-[18px] text-center text-[17px] leading-none">?</span>{t("computerView.help.title")}
          </button>
        </div>
      )}
    </div>
  );
}

function ClipboardMenu({ onClose, onCopy, onPaste }: { onClose: () => void; onCopy: () => void; onPaste: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const motion = useMenuMotion(true);
  usePopoverDismiss(true, root, onClose);
  return (
    <div ref={root} role="menu" aria-label={t("computerView.clipboard")} data-computer-clipboard-menu
      className={cn("computer-glass computer-menu", motion.className)}
      style={{ top: "auto", bottom: "calc(100% + 8px)", left: 0, right: "auto" }}
      onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}
    >
      <button type="button" role="menuitem" className="computer-menu-row" onClick={onCopy}>
        <Copy size={18} aria-hidden="true" />{t("computerView.clipboard.copy")}
      </button>
      <button type="button" role="menuitem" className="computer-menu-row" onClick={onPaste}>
        <ClipboardPaste size={18} aria-hidden="true" />{t("computerView.clipboard.paste")}
      </button>
    </div>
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
    rows: [{ Icon: Hand, title: "computerView.done", body: "computerView.help.done" }],
  },
];

function ComputerHelp({ name, onClose }: { name: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  const title = t("computerView.help.title");
  return (
    <div className="absolute inset-0 z-10 flex items-end justify-center bg-black/40 pb-4 sm:items-center" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-computer-help className="computer-help animate-pop-in motion-reduce:animate-none">
        <div className="relative flex shrink-0 items-center justify-center px-5 pb-3 pt-5">
          <button type="button" onClick={onClose} aria-label={t("common.close")} title={t("common.close")} className="computer-glass computer-round-button absolute left-5 top-4">
            <X size={20} aria-hidden="true" />
          </button>
          <h2 className="text-[17px] font-semibold">{title}</h2>
        </div>
        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-5 pb-6 pt-2">
          {HELP_GROUPS.map((group) => (
            <section key={group.heading} aria-label={t(group.heading)}>
              <h3 className="mb-2 px-3 text-[14px] text-[var(--computer-text-tertiary)]">{t(group.heading)}</h3>
              <div className="computer-help-group">
                {group.rows.map(({ Icon, title: rowTitle, body }) => (
                  <div key={rowTitle} className="computer-help-row flex gap-3 ps-4">
                    <Icon size={18} className="mt-4 shrink-0 text-[var(--computer-text-secondary)]" aria-hidden="true" />
                    <div className="computer-help-text min-w-0 flex-1 py-3.5 pe-4">
                      <div className="text-[16px] leading-[22px]">{t(rowTitle)}</div>
                      <p className="mt-0.5 text-[14px] leading-5 text-[var(--computer-text-secondary)]">{t(body, { name })}</p>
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
