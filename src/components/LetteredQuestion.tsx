import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { botAccentStyle, type AccentBot } from "@/lib/bot-accent";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { moveChoiceFocus } from "./AskCard";

export function choiceLetter(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
}

/** A question with lettered choices. Once `chosen` is set the card folds to the question and that one choice, its
 * letter filled with the bot's colour; the others fold away and nothing is added to the chat. `reply` is the field for
 * the person's own words, behind "Or reply below" under the card. */
export function LetteredQuestion({ title, choices, chosen, accent, onPick, onDismiss, dismissLabel, header, explanation, reply, ownAnswer, dismissed = false, quiet = false, ariaLabel }: {
  title: string;
  choices: readonly string[];
  /** Index into `choices`. */
  chosen: number | null;
  /** The asking bot, for a card drawn outside its chat; inside it the chat's `--bot-accent` applies. */
  accent?: AccentBot;
  onPick?(index: number): void;
  onDismiss?(): void;
  dismissLabel?: string;
  header?: ReactNode;
  explanation?: ReactNode;
  reply?: ReactNode;
  /** The person's own words, typed in a field inside the card under the choices, in place of `reply`. */
  ownAnswer?: OwnAnswer;
  /** Closed without an answer: the question stays, beside a quiet "Dismissed" pill. */
  dismissed?: boolean;
  /** The person has written past this card: its choices recede but still answer. */
  quiet?: boolean;
  ariaLabel: string;
}) {
  const [replying, setReplying] = useState(false);
  const settled = chosen !== null || dismissed;
  const [arrivedSettled] = useState(settled);
  const replyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (replying) replyRef.current?.querySelector<HTMLElement>("textarea, input")?.focus();
  }, [replying]);
  return (
    <div className="w-full max-w-[560px]" style={botAccentStyle(accent)}>
      <div
        role="group"
        aria-label={ariaLabel}
        data-look="ask-card"
        data-ask-card={settled ? "settled" : "pending"}
        data-lettered=""
        data-chosen={chosen !== null ? "" : undefined}
        data-dismissed={dismissed || undefined}
        data-simple-card=""
        className="lettered-card rounded-[20px] border border-hairline bg-card px-4 pb-2.5 pt-3.5 text-start"
      >
        {header && <div className="mb-1.5 pe-6">{header}</div>}
        <div className="flex min-w-0 items-start gap-2">
          <bdi dir="auto" data-lettered-title="" className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-[22px]">{title}</bdi>
          {dismissed && <span data-dismissed-pill="" className="dismissed-pill">{t("question.dismissed")}</span>}
          {!settled && onDismiss && dismissLabel && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label={dismissLabel}
              title={dismissLabel}
              className="-me-1.5 -mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-ink-tertiary hover:bg-ink/[0.07] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus pointer-coarse:size-9"
            >
              <X size={15} />
            </button>
          )}
        </div>
        {explanation && <div className="mt-1 text-[14px] leading-5 text-ink-secondary">{explanation}</div>}
        {ownAnswer && !settled && !explanation && <p data-lettered-own-hint="" className="mt-0.5 text-[14px] leading-5 text-ink-tertiary">{t("question.typeYourOwn")}</p>}
        {!dismissed && <div role="radiogroup" aria-label={title} data-quiet={quiet || undefined} onKeyDown={moveChoiceFocus} className="mt-2 flex flex-col">
          {choices.map((label, index) => {
            const on = index === chosen;
            const gone = settled && !on;
            if (gone && arrivedSettled) return null;
            return (
              <div key={index} data-lettered-row="" data-gone={gone || undefined} inert={gone} className="lettered-row">
                <div className="min-h-0 overflow-hidden">
                  <button
                    type="button"
                    data-ask-choice=""
                    role="radio"
                    aria-checked={on}
                    disabled={settled || !onPick}
                    onClick={() => onPick?.(index)}
                    className={cn(
                      "-mx-2 flex w-[calc(100%+16px)] items-start gap-3 rounded-lg px-2 py-2 text-start text-[15px] leading-[22px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus enabled:hover:bg-ink/[0.045] disabled:cursor-default pointer-coarse:min-h-11 motion-reduce:transition-none",
                      on || quiet ? "text-ink-secondary" : "text-ink",
                    )}
                  >
                    <span aria-hidden="true" data-lettered-badge="" data-on={on || undefined} className="lettered-badge mt-px flex size-5 shrink-0 items-center justify-center rounded-md text-[11px] font-medium">
                      {choiceLetter(index)}
                    </span>
                    <span dir="auto" className="min-w-0 flex-1 break-words [unicode-bidi:plaintext]">{label}</span>
                    {on && <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>}
        {ownAnswer && !settled && <OwnAnswerField {...ownAnswer} />}
      </div>
      {!settled && !ownAnswer && reply && (replying ? <div ref={replyRef} className="mt-2">{reply}</div> : (
        <button
          type="button"
          data-lettered-hint=""
          onClick={() => setReplying(true)}
          className="ms-3 mt-1.5 rounded-md px-1 text-[13px] leading-[18px] text-ink-tertiary hover:text-ink-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {t("question.replyBelow")}
        </button>
      ))}
    </div>
  );
}

export interface OwnAnswer {
  onSend(text: string): void;
  sending: boolean;
  maxLength: number;
}

function OwnAnswerField({ onSend, sending, maxLength }: OwnAnswer) {
  const [value, setValue] = useState("");
  return (
    <input
      type="text"
      dir="auto"
      data-lettered-own=""
      value={value}
      maxLength={maxLength}
      disabled={sending}
      aria-label={t("question.typeYourAnswer")}
      placeholder={t("question.typeYourAnswer")}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing || !value.trim()) return;
        event.preventDefault();
        onSend(value.trim());
      }}
      className="lettered-input mt-1.5 mb-1"
    />
  );
}
