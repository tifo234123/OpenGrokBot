import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { paletteLabel, paletteSwatch, swatchForColor, swatchForLook, type PaletteId } from "@/lib/bot-look";
import { MAUS_COLOR_LABEL, MAUS_COLORS, type MausColor } from "@/lib/mascot";
import { bodyName } from "@/lib/mascot-names";
import { setNewBotNameAsker, unwornColor, type NewBotAnswer, type NewBotAudience, type NewBotPrefill } from "@/lib/new-bot";
import { askPersonalityCreator, isPersonalityCreator } from "@/lib/personality-creator";
import { useShowThreads } from "@/lib/thread-preferences";
import { imeComposing } from "@/lib/send-key";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { BOT_PROFILE_LIMITS } from "../../../shared/bot-profile";
import type { GlossBodyId } from "../../../shared/gloss-bodies";
import { GENERAL_AGENT_PROMPT } from "../../../shared/personality-creator";
import { AgentPromptStep, type PromptChoice } from "../AgentPromptStep";
import { Layer } from "../Layer";
import { MorphingMascot } from "./MorphingMascot";
import { PalettePicker, ShapePicker } from "./LookPickers";
import { reducedMotion } from "../MenuMotion";
import { Select } from "../Select";
import { useAdvancedMode } from "@/lib/interface-mode";
import { SUGGESTION_LOOK } from "@/lib/onboarding-picks";
import { Suggestions, type SuggestionFill } from "./Suggestions";

type Question = { department: string | undefined; team: boolean; answer: (value: NewBotAnswer | null) => void };
type Phase = "open" | "creating" | "leaving";

const FIRST_BODY: GlossBodyId = "pebble";
const LEAVE_MS = 200;

function CardFrame({ card, phase, compact, simple, busy, onEscape, onClose, onSubmit, children }: {
  card: RefObject<HTMLFormElement | null>; phase: Phase; compact: boolean; simple: boolean; busy: boolean;
  onEscape: () => void; onClose: () => void; onSubmit: () => void; children: ReactNode;
}) {
  useModalDialog(card, onEscape);
  return (
    <div className="ui-scrim create-bot-scrim fixed inset-0 z-50 flex items-center justify-center" data-phase={phase}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={card} tabIndex={-1} data-new-bot-name data-compact={compact || undefined} data-simple={simple || undefined} data-phase={phase} role="dialog" aria-modal="true"
        aria-labelledby="new-bot-name-title" aria-busy={busy || undefined}
        className="ui-modal create-bot-card text-ink outline-none"
        onSubmit={(event) => { event.preventDefault(); onSubmit(); }}
        onKeyDownCapture={(event) => { if (imeComposing(event.nativeEvent)) event.stopPropagation(); }}>
        {children}
      </form>
    </div>
  );
}

/** Add agent: the bot's name, its shape and colour over a live preview, its instructions, and on a team who can use it,
 * asked before it is made. The card stays up with the button spinning while the bot is made, then slides away onto its
 * chat; closed before that, the bot is still made. A refusal is shown on the card, which keeps what was entered.
 * Inside a department it is that department's by default. A Personality Creator draft opens it filled in. */
export function CreateBotCard() {
  const [question, setQuestion] = useState<Question | null>(null);
  const [phase, setPhase] = useState<Phase>("open");
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState<GlossBodyId>(FIRST_BODY);
  const [swatch, setSwatch] = useState<PaletteId | undefined>("green");
  const [tint, setTint] = useState(() => paletteSwatch("green").tint);
  const [color, setColor] = useState<MausColor>("green");
  const [cheer, setCheer] = useState(0);
  const [focused, setFocused] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [audience, setAudience] = useState<NewBotAudience>("me");
  const [promptChoice, setPromptChoice] = useState<PromptChoice>("general");
  const [promptText, setPromptText] = useState(GENERAL_AGENT_PROMPT);
  const dispatch = useStoreDispatch();
  const simple = !useAdvancedMode();
  const showThreads = useShowThreads();
  const bots = useStoreSelector((state) => state.bots);
  const teamName = useStoreSelector((state) => state.config?.team?.name);
  const firstColor = useStoreSelector((state) => unwornColor(state.bots));
  const firstColorRef = useRef(firstColor);
  firstColorRef.current = firstColor;
  const input = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLFormElement>(null);
  const leaving = useRef(0);
  const sent = useRef<NewBotAnswer | null>(null);
  const asking = useRef<Question | null>(null);
  asking.current = question;
  useEffect(() => {
    setNewBotNameAsker((department, team, prefill?: NewBotPrefill) => new Promise((resolve) => {
      window.clearTimeout(leaving.current);
      const drafted = prefill?.look;
      const ringed = drafted ? swatchForLook(drafted) : swatchForColor(firstColorRef.current);
      const worn = ringed && paletteSwatch(ringed);
      const opening = drafted?.color ?? worn?.color ?? firstColorRef.current;
      setName(prefill?.name ?? "");
      setBody(prefill?.look.mascotBody ?? FIRST_BODY);
      setSwatch(ringed);
      setTint(drafted?.bodyColor?.toLowerCase() ?? worn?.tint ?? MAUS_COLORS[opening].toLowerCase());
      setColor(opening);
      setPromptChoice(prefill ? "own" : "general");
      setPromptText(prefill?.soul ?? GENERAL_AGENT_PROMPT);
      setAudience(department ? "department" : "me");
      setPhase("open");
      setError(null);
      setEngaged(false);
      sent.current = null;
      setQuestion({ department, team, answer: resolve });
    }), {
      made: (answer) => {
        if (sent.current !== answer) return;
        sent.current = null;
        if (reducedMotion()) { setQuestion(null); return; }
        setPhase("leaving");
        leaving.current = window.setTimeout(() => setQuestion(null), LEAVE_MS);
      },
      refused: (answer, message) => {
        if (sent.current !== answer) return null;
        sent.current = null;
        return new Promise((resolve) => {
          setQuestion((asked) => asked && { ...asked, answer: resolve });
          setError(message);
          setPhase("open");
        });
      },
    });
    return () => { setNewBotNameAsker(null); window.clearTimeout(leaving.current); asking.current?.answer(null); };
  }, []);
  const open = question !== null;
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { if (error) input.current?.focus(); }, [error]);
  if (!question) return null;
  const { department, team } = question;
  const busy = phase !== "open";
  const compact = focused && engaged && !busy;
  const close = () => { sent.current = null; setQuestion(null); question.answer(null); };
  const askCreator = promptChoice === "creator";
  const chooseSwatch = (id: PaletteId) => {
    if (busy) return;
    setSwatch(id);
    setTint(paletteSwatch(id).tint);
    setColor(paletteSwatch(id).color);
    setCheer((n) => n + 1);
  };
  const chooseBody = (id: GlossBodyId) => { if (!busy) setBody(id); };
  const fill = ({ name: named, soul, suggestion }: SuggestionFill) => {
    if (busy) return;
    const look = SUGGESTION_LOOK[suggestion];
    setName(named);
    setBody(look.body);
    chooseSwatch(look.swatch);
    setPromptChoice("own");
    setPromptText(soul);
    input.current?.focus({ preventScroll: true });
    if (card.current) card.current.scrollTop = 0;
  };
  const look = () => ({ mascotBody: body, color, bodyColor: tint });
  const create = () => {
    if (busy) return;
    if (askCreator) {
      const text = name.trim()
        ? t("addAgent.prompt.askMessage", { name: name.trim(), body: bodyName(body), color: t(swatch ? paletteLabel(swatch) : MAUS_COLOR_LABEL[color]) })
        : t("addAgent.prompt.askMessageUnnamed");
      close();
      askPersonalityCreator(dispatch, bots, text, showThreads);
      return;
    }
    if (!name.trim()) return;
    const soul = promptChoice === "own" ? promptText.trim() || GENERAL_AGENT_PROMPT : GENERAL_AGENT_PROMPT;
    const answer: NewBotAnswer = { name: name.trim(), audience, look: look(), soul };
    sent.current = answer;
    setError(null);
    setPhase("creating");
    input.current?.blur();
    card.current?.focus();
    question.answer(answer);
  };
  return (
    <Layer modal>
      <CardFrame card={card} phase={phase} compact={compact} simple={simple} busy={busy} onClose={close} onSubmit={create}
        onEscape={() => { if (compact) setEngaged(false); else close(); }}>
        <div className="create-bot-head">
          <button type="button" onClick={close} aria-label={t("common.close")} title={t("common.close")}
            className="create-bot-close"><X size={18} aria-hidden="true" /></button>
          <h2 id="new-bot-name-title" className="truncate text-center text-[17px] font-semibold">
            {department ? t("newBot.inDepartment", { department }) : t(simple ? "addAgent.simple.title" : "addAgent.title")}
          </h2>
        </div>
        <div className="create-bot-stage" data-add-agent-preview={body}>
          <MorphingMascot body={body} bodyColor={tint} size={150} cheer={cheer} label={name.trim() || undefined} />
        </div>
        <input ref={input} value={name} required={!askCreator} maxLength={BOT_PROFILE_LIMITS.name} dir="auto"
          aria-label={t("botSettings.simple.name")} placeholder={t(simple ? "addAgent.simple.namePlaceholder" : "addAgent.namePlaceholder")} readOnly={busy}
          onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setEngaged(false); }}
          onPointerDown={() => setEngaged(true)}
          onChange={(event) => { setName(event.target.value); setEngaged(true); if (!name.trim() && event.target.value.trim()) setCheer((n) => n + 1); }}
          className="create-bot-name bg-control text-ink placeholder:text-ink-tertiary" />
        <span id="add-agent-avatar" className="sr-only">{t("addAgent.avatar")}</span>
        <ShapePicker value={body} onChange={chooseBody} bodyColor={tint} labelledBy="add-agent-avatar" keepFocus={compact} />
        <div className="create-bot-more" inert={compact || undefined} data-hidden={compact || undefined}>
          <div className="min-h-0">
            <span id="add-agent-color" className="sr-only">{t("addAgent.color")}</span>
            <PalettePicker value={swatch} onChange={chooseSwatch} labelledBy="add-agent-color" />
            <AgentPromptStep choice={promptChoice} onChoice={setPromptChoice} text={promptText} onText={setPromptText} creator={bots.some(isPersonalityCreator)} />
            {team && <>
              <label data-new-bot-audience={audience} className="mt-4 flex items-center justify-between gap-3 text-[13px] text-ink-secondary">
                <span className="shrink-0">{t("newBot.whoCanUse")}</span>
                <Select size="sm" className="max-w-[65%]" value={audience} onChange={(event) => setAudience(event.target.value as NewBotAudience)}>
                  {department && <option value="department">{t("newBot.audience.department", { department })}</option>}
                  {!department && <option value="me">{t("newBot.audience.me")}</option>}
                  <option value="everyone">{teamName ? t("teamSettings.everyone", { team: teamName }) : t("newBot.audience.everyone")}</option>
                  {department && <option value="me">{t("newBot.audience.me")}</option>}
                </Select>
              </label>
              {department && audience === "me" && <p data-new-bot-outside className="mt-1.5 text-[12px] leading-4 text-ink-tertiary">{t("newBot.audience.meOutside", { department })}</p>}
            </>}
          </div>
        </div>
        <div className="create-bot-dock">
          {error && <p role="alert" data-add-agent-error className="mt-4 text-center text-[13px] leading-[18px] text-danger">{error}</p>}
          <button type="submit" disabled={!busy && !askCreator && !name.trim()} aria-disabled={busy || undefined}
            onMouseDown={(event) => { if (compact) event.preventDefault(); }}
            className={cn("create-bot-submit ui-button ui-button-pill ui-button-primary", busy && "pointer-events-none")}>
            {busy && <Loader2 size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
            {t(askCreator ? "addAgent.prompt.ask" : "addAgent.create")}
          </button>
          <span role="status" className="sr-only">{busy ? t("addAgent.creating") : ""}</span>
        </div>
        {simple && !compact && !busy && <Suggestions onPick={fill} />}
      </CardFrame>
    </Layer>
  );
}
