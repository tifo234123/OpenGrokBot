import { MausAvatar } from "../Avatar";
import { paletteSwatch } from "@/lib/bot-look";
import { t } from "@/lib/i18n";
import { onboardingPicks, suggestionsFor, SUGGESTION_LOOK, type Suggestion } from "@/lib/onboarding-picks";

export interface SuggestionFill { name: string; soul: string; suggestion: Suggestion }

/** Five ready-made bots under Simple mode's create-bot card, picked by what the person said they work on in the welcome;
 * one fills the card in. */
export function Suggestions({ onPick }: { onPick: (fill: SuggestionFill) => void }) {
  const picks = suggestionsFor(onboardingPicks().role);
  return (
    <section data-create-bot-suggestions="" aria-labelledby="create-bot-suggestions" className="create-bot-suggestions mt-5">
      <h3 id="create-bot-suggestions" className="px-1 text-[13px] font-medium leading-[18px] text-ink-secondary">{t("addAgent.suggestions.title")}</h3>
      <div className="mt-2 flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
        {picks.map((id) => {
          const look = SUGGESTION_LOOK[id];
          const swatch = paletteSwatch(look.swatch);
          const name = t(`addAgent.suggestions.${id}.name`);
          const job = t(`addAgent.suggestions.${id}.job`);
          return (
            <button key={id} type="button" data-suggestion={id} onClick={() => onPick({ name, soul: t("addAgent.suggestions.soul", { name, job }), suggestion: id })}
              className="flex w-[168px] shrink-0 snap-start flex-col gap-1.5 rounded-xl bg-ink/[0.06] p-2.5 text-start transition-colors duration-[120ms] hover:bg-ink/[0.1] motion-reduce:transition-none">
              <MausAvatar color={swatch.color} bodyId={look.body} bodyColor={swatch.tint} size={28} animated={false} />
              <span className="truncate text-[13px] font-medium leading-[18px] text-ink">{name}</span>
              <span className="line-clamp-2 text-[12px] leading-4 text-ink-secondary">{job}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
