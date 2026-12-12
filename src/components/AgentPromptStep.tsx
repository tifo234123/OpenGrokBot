import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { BOT_PROFILE_LIMITS } from "../../shared/bot-profile";
import { KeepGeneralHint } from "./KeepGeneralHint";

/** Where a new agent's instructions come from: a chat with the Personality Creator, the person's own text, or the
 * general starting prompt. */
export type PromptChoice = "creator" | "own" | "general";

const CHOICES: ReadonlyArray<{ id: PromptChoice; label: LocaleKey; hint?: LocaleKey }> = [
  { id: "general", label: "addAgent.prompt.general", hint: "addAgent.prompt.generalHint" },
  { id: "own", label: "addAgent.prompt.own" },
  { id: "creator", label: "addAgent.prompt.creator", hint: "addAgent.prompt.creatorHint" },
];

export function AgentPromptStep({ choice, onChoice, text, onText, creator }: {
  choice: PromptChoice; onChoice: (choice: PromptChoice) => void; text: string; onText: (text: string) => void;
  /** This place has a Personality Creator to ask. */
  creator: boolean;
}) {
  return (
    <div role="radiogroup" aria-labelledby="add-agent-prompt" className="mt-4">
      <span id="add-agent-prompt" className="block text-[13px] text-ink-secondary">{t("addAgent.prompt.label")}</span>
      <div className="mt-1.5 flex flex-col gap-1">
        {CHOICES.filter((option) => creator || option.id !== "creator").map((option) => (
          <button key={option.id} type="button" role="radio" aria-checked={choice === option.id} data-add-agent-prompt={option.id}
            onClick={() => onChoice(option.id)}
            className={cn("flex items-start gap-2.5 rounded-xl px-3 py-2 text-left", choice === option.id ? "bg-ink/[0.07]" : "hover:bg-ink/[0.04]")}>
            <span aria-hidden="true" className={cn("mt-[3px] flex size-3.5 shrink-0 items-center justify-center rounded-full border", choice === option.id ? "border-ink/70" : "border-ink/30")}>
              {choice === option.id && <span className="size-1.5 rounded-full bg-ink" />}
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] leading-5 text-ink">{t(option.label)}</span>
              {option.hint && <span className="block text-[12px] leading-4 text-ink-tertiary">{t(option.hint)}</span>}
            </span>
          </button>
        ))}
      </div>
      {choice === "own" && <>
        <textarea data-add-agent-prompt-text value={text} rows={7} maxLength={BOT_PROFILE_LIMITS.soul} aria-label={t("addAgent.prompt.label")}
          onChange={(event) => onText(event.target.value)}
          className="mt-2 w-full resize-y rounded-lg border border-hairline/50 bg-inset px-3 py-2 text-[13px] leading-[18px] text-ink focus:border-focus focus:outline-none" />
        <KeepGeneralHint text={text} />
      </>}
    </div>
  );
}
