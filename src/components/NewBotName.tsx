import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { colorSwatch, MAUS_COLOR_LABEL, MAUS_COLOR_NAMES, MAUS_COLORS, type MausColor } from "@/lib/mascot";
import { bodyName } from "@/lib/mascot-names";
import { setNewBotNameAsker, unwornColor, type NewBotAnswer, type NewBotAudience, type NewBotPrefill } from "@/lib/new-bot";
import { askPersonalityCreator, isPersonalityCreator } from "@/lib/personality-creator";
import { useShowThreads } from "@/lib/thread-preferences";
import { imeComposing } from "@/lib/send-key";
import { useAdvancedMode } from "@/lib/interface-mode";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { BOT_PROFILE_LIMITS } from "../../shared/bot-profile";
import type { GlossBodyId } from "../../shared/gloss-bodies";
import { GENERAL_AGENT_PROMPT } from "../../shared/personality-creator";
import { AgentPromptStep, type PromptChoice } from "./AgentPromptStep";
import { MausAvatar } from "./Avatar";
import { CreateBotCard } from "./create-bot/CreateBotCard";
import { Select } from "./Select";

type Question = { department: string | undefined; team: boolean; answer: (value: NewBotAnswer | null) => void };

const BODIES: readonly GlossBodyId[] = ["cursor", "pebble", "droplet", "softcube", "bean", "softstar"];
const FIRST_BODY: GlossBodyId = "pebble";
const LABEL = "block text-[13px] text-ink-secondary";

/** One tab stop per radio group: the arrows move the choice and the focus with it, wrapping, and Home and End go to
 * the ends. */
function radioKeys<T extends string>(options: readonly T[], value: T, choose: (next: T) => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    const index = options.indexOf(value), last = options.length - 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? last
      : event.key === "ArrowRight" || event.key === "ArrowDown" ? (index >= last ? 0 : index + 1)
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? (index <= 0 ? last : index - 1) : null;
    if (next === null) return;
    event.preventDefault();
    choose(options[next]!);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };
}

const tabStop = <T extends string>(options: readonly T[], value: T, option: T) => option === (options.includes(value) ? value : options[0]) ? 0 : -1;

/** Add agent: the bot's name, its avatar and colour, its instructions, and on a team who can use it, asked before it is
 * made. Inside a department it is that department's by default. A Personality Creator draft opens it filled in. */
function AddAgentSheet() {
  const [question, setQuestion] = useState<Question | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState<GlossBodyId>(FIRST_BODY);
  const [color, setColor] = useState<MausColor>("green");
  const [audience, setAudience] = useState<NewBotAudience>("me");
  const [promptChoice, setPromptChoice] = useState<PromptChoice>("general");
  const [promptText, setPromptText] = useState(GENERAL_AGENT_PROMPT);
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const bots = useStoreSelector((state) => state.bots);
  const teamName = useStoreSelector((state) => state.config?.team?.name);
  const firstColor = useStoreSelector((state) => unwornColor(state.bots));
  const firstColorRef = useRef(firstColor);
  firstColorRef.current = firstColor;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setNewBotNameAsker((department, team, prefill?: NewBotPrefill) => new Promise((resolve) => {
      setName(prefill?.name ?? "");
      setBody(prefill?.look.mascotBody ?? FIRST_BODY);
      setColor(prefill?.look.color ?? firstColorRef.current);
      setPromptChoice(prefill ? "own" : "general");
      setPromptText(prefill?.soul ?? GENERAL_AGENT_PROMPT);
      setAudience(department ? "department" : "me");
      setQuestion({ department, team, answer: resolve });
    }));
    return () => setNewBotNameAsker(null);
  }, []);
  const open = question !== null;
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    input.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, [open]);
  if (!question) return null;
  const { department, team } = question;
  const tint = MAUS_COLORS[color];
  const done = (value: NewBotAnswer | null) => { setQuestion(null); question.answer(value); };
  const askCreator = promptChoice === "creator";
  const create = () => {
    if (askCreator) {
      const text = name.trim()
        ? t("addAgent.prompt.askMessage", { name: name.trim(), body: bodyName(body), color: t(MAUS_COLOR_LABEL[color]) })
        : t("addAgent.prompt.askMessageUnnamed");
      done(null);
      askPersonalityCreator(dispatch, bots, text, showThreads);
      return;
    }
    const soul = promptChoice === "own" ? promptText.trim() || GENERAL_AGENT_PROMPT : GENERAL_AGENT_PROMPT;
    if (name.trim()) done({ name: name.trim(), audience, look: { mascotBody: body, color }, soul });
  };
  return createPortal(
    <div className="ui-scrim fixed inset-0 z-50 flex items-center justify-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) done(null); }}>
      <form data-new-bot-name role="dialog" aria-modal="true" aria-labelledby="new-bot-name-title"
        className="ui-modal bg-menu max-h-[94dvh] w-full max-w-[420px] overflow-y-auto p-5 text-ink"
        onSubmit={(event) => { event.preventDefault(); create(); }}
        onKeyDown={(event) => {
          if (imeComposing(event.nativeEvent)) { event.stopPropagation(); return; }
          if (event.key === "Escape") { event.stopPropagation(); done(null); }
          if (event.key !== "Tab") return;
          const controls = [...event.currentTarget.querySelectorAll<HTMLElement>("input, select, button:enabled")];
          const first = controls[0], last = controls.at(-1);
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }}>
        <h2 id="new-bot-name-title" className="truncate text-[17px] font-semibold">{department ? t("newBot.inDepartment", { department }) : t("addAgent.title")}</h2>
        <div data-add-agent-preview={body} className="flex justify-center pb-1 pt-4">
          <span key={body} data-mascot-idle="" className="mascot-pop flex">
            <MausAvatar bodyId={body} color={color} bodyColor={tint} size={88} animated={false} trackPointer={false} label={name.trim() || undefined} />
          </span>
        </div>
        <label className={LABEL}>{t("botSettings.simple.name")}
          <input ref={input} value={name} required={!askCreator} maxLength={BOT_PROFILE_LIMITS.name} onChange={(event) => setName(event.target.value)}
            className="mt-1 w-full rounded-lg border border-hairline/50 bg-inset px-3 py-2 text-[14px] text-ink focus:border-focus focus:outline-none" />
        </label>
        <div role="radiogroup" aria-labelledby="add-agent-avatar" className="mt-4" onKeyDown={radioKeys(BODIES, body, setBody)}>
          <span id="add-agent-avatar" className={LABEL}>{t("addAgent.avatar")}</span>
          <div className="mt-1.5 grid grid-cols-6 gap-1.5">
            {BODIES.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={body === id} aria-label={t("mascot.useBody", { name: bodyName(id) })} title={bodyName(id)}
                data-add-agent-body={id} tabIndex={tabStop(BODIES, body, id)} onClick={() => setBody(id)}
                className={cn("flex aspect-square items-center justify-center rounded-full", body === id ? "bg-ink/[0.08] ring-[1.5px] ring-inset ring-ink/25" : "hover:bg-ink/[0.05]")}>
                <MausAvatar bodyId={id} color={color} bodyColor={tint} size={36} animated={false} trackPointer={false} />
              </button>
            ))}
          </div>
        </div>
        <div role="radiogroup" aria-labelledby="add-agent-color" className="mt-4" onKeyDown={radioKeys(MAUS_COLOR_NAMES, color, setColor)}>
          <span id="add-agent-color" className={LABEL}>{t("addAgent.color")}</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {MAUS_COLOR_NAMES.map((swatch) => (
              <button key={swatch} type="button" role="radio" aria-checked={color === swatch} aria-label={t(MAUS_COLOR_LABEL[swatch])} title={t(MAUS_COLOR_LABEL[swatch])}
                data-add-agent-color={swatch} tabIndex={tabStop(MAUS_COLOR_NAMES, color, swatch)} onClick={() => setColor(swatch)}
                className={cn("size-7 rounded-full", color === swatch && "outline-2 outline-offset-2 outline-ink/80")}
                style={{ background: colorSwatch(swatch) }} />
            ))}
          </div>
        </div>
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
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => done(null)} className="ui-button ui-button-md rounded-full px-4">{t("common.cancel")}</button>
          <button type="submit" disabled={!askCreator && !name.trim()} className="ui-button ui-button-md ui-button-primary rounded-full px-4">{t(askCreator ? "addAgent.prompt.ask" : "addAgent.create")}</button>
        </div>
      </form>
    </div>, document.body,
  );
}

/** Simple mode asks with the create-bot card; Advanced mode keeps the compact sheet. */
export function NewBotNameHost() {
  return useAdvancedMode() ? <AddAgentSheet /> : <CreateBotCard />;
}
