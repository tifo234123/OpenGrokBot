import { useSharedClock } from "@/lib/shared-clock";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { WorkingTimer } from "@/components/WorkingIndicator";
import { phraseAt, phraseHoldMs } from "@/lib/live-activity";
import { quietText, silenceText, type NowStep } from "@/lib/now-steps";
import { silentSince } from "@/state/turn-status";
import { t } from "@/lib/i18n";
import { formatElapsed } from "@/lib/working-time";
import type { StepQuiet } from "../../shared/turn-progress";
import { reducedMotion } from "./MenuMotion";
import { turnGlyph } from "./turn-glyph";
import { MascotDots } from "./MascotDots";
import { GENERIC_PHASE } from "@/lib/friendly-activity";

const FADE_MS = 320;
/** How long `.turn-mascot-out` runs before the line is taken off the page. */
export const PRESENCE_OUT_MS = 300;
/** The room a gone line keeps: Advanced's 36px avatar, or Simple mode's 37px mascot. */
const PRESENCE_ROW_HEIGHT = "h-9";
const SIMPLE_ROW_HEIGHT = "h-[37px]";
export const SIMPLE_MASCOT_PX = 37;
/** Simple mode's label swap: the old words go out, then the new ones come up in place, never both legible at once. */
export const LABEL_FADE_MS = 250;
/** Simple mode's least time between two labels, so steps arriving in quick succession do not flicker. */
export const LABEL_HOLD_MS = 1000;

type LabelKind = "thinking" | "step" | "typing";
interface HeldLabel { text: string; kind: LabelKind }

/** Simple mode's label, changed at most once per `LABEL_HOLD_MS` while `live`; a named step stays up through the
 * thinking between the turn's tool calls. */
function useHeldLabel(next: HeldLabel, live: boolean): HeldLabel {
  const [held, setHeld] = useState(() => ({ label: next, at: Date.now() }));
  const want = live && held.label.kind === "step" && next.kind === "thinking" ? held.label : next;
  const changed = want.text !== held.label.text || want.kind !== held.label.kind;
  useEffect(() => {
    if (!changed) return;
    const take = () => setHeld({ label: { text: want.text, kind: want.kind }, at: Date.now() });
    const wait = live ? held.at + LABEL_HOLD_MS - Date.now() : 0;
    if (wait <= 0) {
      take();
      return;
    }
    const timer = setTimeout(take, wait);
    return () => clearTimeout(timer);
  }, [changed, want.text, want.kind, live, held.at]);
  return live ? held.label : next;
}

export function useRotatingPhrase(
  phrases: readonly string[],
  phase: string,
  seed: string,
  active: boolean,
): { current: string; previous: string | null } {
  const phaseSeed = `${seed}|${phase}`;
  const [clock, setClock] = useState({ phaseSeed, step: 0 });
  if (clock.phaseSeed !== phaseSeed) setClock({ phaseSeed, step: 0 });
  const step = clock.phaseSeed === phaseSeed ? clock.step : 0;
  const current = phraseAt(phrases, phaseSeed, step);
  // Set while rendering, so the new phrase's first frame already enters instead of showing whole for one frame.
  const [swap, setSwap] = useState<{ shown: string; previous: string | null }>({ shown: current, previous: null });
  if (swap.shown !== current) setSwap({ shown: current, previous: swap.shown });
  const previous = swap.shown === current ? swap.previous : swap.shown;

  useEffect(() => {
    if (!active || phrases.length < 2) return;
    const timer = setTimeout(() => setClock({ phaseSeed, step: step + 1 }), phraseHoldMs(phaseSeed, step));
    return () => clearTimeout(timer);
  }, [active, phrases.length, phaseSeed, step]);

  useEffect(() => {
    if (swap.previous === null) return;
    const timer = setTimeout(() => setSwap((now) => now === swap ? { shown: now.shown, previous: null } : now), FADE_MS);
    return () => clearTimeout(timer);
  }, [swap]);

  return { current, previous };
}

const SHEEN_PERIOD_MS = 2000;

export function ShimmerPhrase({ text, className }: { text: string; className?: string }) {
  const [delay] = useState(() => `-${Date.now() % SHEEN_PERIOD_MS}ms`);
  return (
    <span className={cn("thinking-shimmer [grid-area:1/1]", className)} style={{ "--sheen-period": `${SHEEN_PERIOD_MS}ms`, "--sheen-delay": delay } as CSSProperties}>
      {text}
      <span aria-hidden="true" className="thinking-sheen"><span data-text={text} /></span>
    </span>
  );
}

const NOTHING: readonly string[] = [];

/** One line of words that crossfades to the next, opacity only, over `LABEL_FADE_MS`. */
function FadingLabel({ text, className }: { text: string; className?: string }) {
  const [swap, setSwap] = useState<{ shown: string; previous: string | null }>({ shown: text, previous: null });
  if (swap.shown !== text) setSwap({ shown: text, previous: swap.shown });
  const previous = swap.shown === text ? swap.previous : swap.shown;
  useEffect(() => {
    if (swap.previous === null) return;
    const timer = setTimeout(() => setSwap((now) => now === swap ? { shown: now.shown, previous: null } : now), LABEL_FADE_MS);
    return () => clearTimeout(timer);
  }, [swap]);
  return (
    <span className="relative grid min-w-0">
      {previous !== null && <span key={`out:${previous}`} aria-hidden="true" data-turn-label-out="" className={cn("turn-label-out [grid-area:1/1]", className)}>{previous}</span>}
      <span key={`in:${text}`} data-turn-label="" className={cn("[grid-area:1/1]", previous !== null && "turn-label-in", className)}>{text}</span>
    </span>
  );
}

/** What kind of step is running now, as a glyph before its phrase; it morphs in when the kind changes. */
function NowGlyph({ activity, className }: { activity?: string; className?: string }) {
  const Glyph = turnGlyph(activity);
  if (!Glyph) return null;
  return (
    <span aria-hidden="true" data-turn-glyph={activity} className={cn("flex shrink-0 items-center", className)}>
      <Glyph key={activity} size={14} className="animate-icon-morph" />
    </span>
  );
}

/** The steps this turn has finished, as compact rows above the live line, each led by `mark` in the avatar's column. */
function StepTrail({ steps, mark, simple }: { steps: readonly NowStep[]; mark?: ReactNode; simple: boolean }) {
  return (
    <ol data-turn-trail="" className="flex min-w-0 max-w-full flex-col">
      {steps.map((step) => (
        <li key={step.id} data-turn-step={step.state} title={step.hover} className={cn("turn-step-in flex min-w-0 max-w-full items-center gap-2 text-[13px] leading-6 text-ink-tertiary", simple && "ps-2")}>
          <span aria-hidden="true" className={cn("flex shrink-0 justify-center", simple ? "w-7" : "w-9")}>
            {step.state === "failed" ? <X size={12} className="text-danger" /> : mark ?? <Check size={12} />}
          </span>
          <span dir="auto" className="min-w-0 truncate">{step.label}</span>
          {step.state === "failed" && <span className="sr-only">{t("chat.now.stateFailed")}</span>}
        </li>
      ))}
    </ol>
  );
}
// The spaces keep copied text readable; the flex gap does the spacing on screen.
const Dot = () => <span aria-hidden="true" className="text-[12px] text-ink-tertiary"> · </span>;

/** "last output 2 min ago" counts on by itself; the other states change only with a new frame. */
function QuietPart({ quiet }: { quiet: StepQuiet }) {
  const now = useSharedClock(15_000, quiet.kind === "output");
  return <><Dot /><span data-turn-quiet="" className="text-[12px] text-ink-tertiary">{quietText(quiet, now)}</span></>;
}

/** "nothing new for 5 min" when the whole turn has gone silent, counted from the last frame this window saw. */
function SilencePart({ threadId }: { threadId: string }) {
  const now = useSharedClock(15_000);
  const text = silenceText(silentSince(threadId), now);
  return text ? <><Dot /><span data-turn-silent="" className="text-[12px] text-ink-tertiary">{text}</span></> : null;
}

/** The turn's live status line: "Working · 1m 12s · Running scrape.py · busy, no output yet". The lead word and the
 * timer stay for the whole turn; `phrases` say what is happening now and rotate through their alternates; `size` is how
 * much of the file is written; `quiet` is how a long step is doing. With nothing to say the line is the lead and the timer
 * alone. The part that is live shimmers. `simple` draws Simple mode's quiet line instead: the avatar and one phrase for
 * what is happening now. With a `card`, the line is a button that unfolds it underneath. */
export function TurnPresence({
  avatar,
  visible,
  label,
  phrases,
  phase,
  seed = "",
  answering = false,
  since = null,
  size,
  simple = false,
  detail,
  hover,
  quiet,
  threadId,
  stepCount,
  activity,
  trail,
  mark,
  card,
  cardLabel,
  className,
  reserve = false,
  typing = false,
  dotColor = "var(--bot-accent-mark, var(--color-ink-tertiary))",
}: {
  avatar: ReactNode;
  visible: boolean;
  label?: string;
  phrases?: readonly string[];
  phase?: string;
  seed?: string;
  answering?: boolean;
  since?: number | null;
  size?: string;
  simple?: boolean;
  /** Simple mode: Advanced's wording for what is happening now, kept in the row's tooltip with the timer and size. */
  detail?: string;
  /** The whole command, query or address behind the phrase. */
  hover?: string;
  quiet?: StepQuiet;
  /** The thread whose live frames tell whether the turn has gone silent. */
  threadId?: string;
  /** Tool calls started in the current turn, shown beside the timer while the bot is working. */
  stepCount?: number;
  /** The live step's kind (`turn.progress`'s activity), drawn as a glyph before its phrase. */
  activity?: string;
  /** Finished steps of this turn, kept above the line while it works; leave it out where the chat already shows them. */
  trail?: readonly NowStep[];
  /** A small mark leading each finished step, in the avatar's column. */
  mark?: ReactNode;
  card?: ReactNode;
  cardLabel?: string;
  className?: string;
  /** Keeps the line's room while it is gone, so the rows above it rest where it will push them and nothing moves when
   * it comes or goes. */
  reserve?: boolean;
  /** Simple mode: the bot is writing its reply, so the mascot folds into dots and the line says so. */
  typing?: boolean;
  /** Simple mode: the colour of the dots the mascot folds into. */
  dotColor?: string;
}) {
  const [mounted, setMounted] = useState(visible);
  const [presencePhase, setPhase] = useState<"think" | "answer" | "out">(answering ? "answer" : "think");
  const [open, setOpen] = useState(false);
  const wasAnswering = useRef(answering);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const cardId = useId();
  const statusId = useId();

  useEffect(() => {
    if (visible) {
      setMounted(true);
      setPhase(answering ? "answer" : "think");
      wasAnswering.current = answering;
      return;
    }
    if (!mounted) return;
    const handoff = wasAnswering.current;
    wasAnswering.current = false;
    if (handoff || reducedMotion()) {
      setMounted(false);
      return;
    }
    setPhase("out");
    const timer = setTimeout(() => setMounted(false), PRESENCE_OUT_MS);
    return () => clearTimeout(timer);
  }, [visible, answering, mounted]);

  // Until the effect below has run, a presence becoming visible enters as a fresh one would, whatever it last left.
  const phaseNow = !mounted && visible ? (answering ? "answer" : "think") : presencePhase;
  const showWorking = phaseNow === "think";
  // Leaving, the line stays to fade out beside the settling mascot; handing over to the answer, it goes at once.
  const showLine = phaseNow !== "answer";
  const expandable = Boolean(card) && showWorking;
  useEffect(() => {
    if (!expandable) setOpen(false);
  }, [expandable]);
  useEffect(() => {
    if (!open) return;
    const fold = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const inside = Boolean(root.current?.contains(document.activeElement));
      if (!inside && document.activeElement && document.activeElement !== document.body) return;
      event.preventDefault();
      setOpen(false);
      if (inside) toggle.current?.focus();
    };
    document.addEventListener("keydown", fold);
    return () => document.removeEventListener("keydown", fold);
  }, [open]);
  const lead = label ?? t("chat.activity.working");
  const stepsLabel = !simple && stepCount !== undefined && stepCount > 0
    ? (stepCount === 1 ? t("chat.activity.stepsOne") : t("chat.activity.stepsMany", { count: stepCount }))
    : null;
  const now = phrases && phrases.length > 0 ? phrases : null;
  // Shown in the commit that makes it visible, not a frame later: the rows above it take their places once.
  const shown = mounted || visible;
  const { current, previous } = useRotatingPhrase(now ?? NOTHING, phase ?? now?.[0] ?? "", seed, !simple && shown && showWorking && now !== null);
  const typingNow = simple && typing && showWorking;
  const simpleLabel = useHeldLabel({
    text: typingNow ? t("chat.typing") : now ? (label ? `${label} · ${now[0]}` : now[0]!) : label ?? t("chat.typing"),
    kind: typingNow ? "typing" : (phase ?? "") === GENERIC_PHASE ? "thinking" : "step",
  }, simple && shown);
  // Simple mode hands the line's place straight to the reply.
  if (!shown || (simple && phaseNow === "answer")) return reserve ? <div aria-hidden="true" data-turn-tail="" className={cn(simple ? SIMPLE_ROW_HEIGHT : PRESENCE_ROW_HEIGHT, className)} /> : null;
  const dotsNow = simple && showWorking && simpleLabel.kind !== "step";
  const status = showLine && simple ? (
    <span id={statusId} className="flex min-w-0 items-baseline gap-x-1.5 text-[15px] leading-[22px] text-ink-tertiary" data-turn-status>
      <span className="turn-phrase relative grid min-w-0" title={hover} data-turn-now={now && simpleLabel.kind !== "typing" ? "" : undefined}>
        <FadingLabel text={simpleLabel.text} className="line-clamp-2 break-words" />
      </span>
      {now && quiet && <QuietPart quiet={quiet} />}
    </span>
  ) : showLine ? (
    <span id={statusId} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1 leading-none" data-turn-status>
      {now ? <span className="text-[13px] text-ink-secondary">{lead}</span> : <ShimmerPhrase text={lead} className="text-[13px]" />}
      {since !== null && (
        <>
          <Dot />
          <WorkingTimer since={since} className="text-[12px] text-ink-tertiary" />
        </>
      )}
      {stepsLabel && (
        <>
          <Dot />
          <span data-turn-step-count="" className="text-[12px] tabular-nums text-ink-tertiary">{stepsLabel}</span>
        </>
      )}
      {now && (
        <>
          <Dot />
          <NowGlyph activity={activity} className="self-center text-ink-tertiary" />
          {/* One phrase at a time: a fading old phrase sat out of flow and a longer one drew over the size beside it. */}
          <span className="turn-phrase relative grid min-w-0 max-w-full text-[13px]" title={hover} data-turn-now>
            <ShimmerPhrase
              key={`in:${current}`}
              text={current}
              className={cn("truncate", previous !== null && "turn-phrase-in")}
            />
          </span>
          {size && (
            <>
              <Dot />
              <span className="text-[12px] tabular-nums text-ink-tertiary" data-turn-size>{size}</span>
            </>
          )}
          {quiet && <QuietPart quiet={quiet} />}
        </>
      )}
      {threadId && !quiet && <SilencePart threadId={threadId} />}
    </span>
  ) : null;
  return (
    <div ref={root} data-phase={phaseNow} className={cn("turn-presence flex min-w-0 max-w-full flex-col items-start", className)}>
      {showLine && !open && trail && trail.length > 0 && <StepTrail steps={trail} mark={mark} simple={simple} />}
      <div
        data-turn-row=""
        title={simple && showWorking ? [lead, since !== null ? formatElapsed(Date.now() - since) : null, detail ?? (now ? current : null), size].filter(Boolean).join(" · ") : undefined}
        className={cn(
          simple ? "flex min-h-[37px] min-w-0 max-w-full items-center gap-3" : "flex min-w-0 max-w-full items-center gap-2",
          phaseNow === "think" && "turn-mascot-in",
          phaseNow === "out" && "turn-mascot-out",
        )}
      >
        {simple ? avatar != null && (
          <span data-turn-mascot="" className="flex shrink-0">
            <MascotDots dots={dotsNow} glance color={dotColor} size={SIMPLE_MASCOT_PX}>{avatar}</MascotDots>
          </span>
        ) : avatar != null && <span data-turn-mascot="" className={cn("flex shrink-0", showWorking ? "turn-sprout" : "turn-settle")}>{avatar}</span>}
        {expandable ? (
          <button
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls={cardId}
            aria-label={cardLabel}
            aria-describedby={statusId}
            onClick={() => setOpen((shown) => !shown)}
            className="turn-now-toggle"
          >
            {status}
            <ChevronDown aria-hidden="true" size={12} strokeWidth={2} className={cn("turn-now-chevron", open && "rotate-180")} />
          </button>
        ) : status}
      </div>
      {expandable && open && (
        <div id={cardId} role="region" aria-label={cardLabel} className="turn-now-card">
          {card}
        </div>
      )}
    </div>
  );
}
