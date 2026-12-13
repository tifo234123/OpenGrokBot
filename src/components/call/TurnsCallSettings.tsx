import { ChevronRight } from "lucide-react";

import { t } from "@/lib/i18n";
import { useStoreDispatch } from "@/state/store-select";
import { openBotSettings } from "../bot-panel/panel-link";
import { VoiceHearingSetting } from "../VoiceHearingSetting";
import { VoicePlaybackRateSetting } from "../VoicePlaybackRateSetting";

/** A Take turns call's settings: the bot's voice opens its voice page; speed and the language it hears change here. */
export function TurnsCallSettings({ onLeave }: { onLeave: () => void }) {
  const dispatch = useStoreDispatch();
  return (
    <div
      role="group"
      aria-label={t("call.live.settings")}
      data-turns-call-settings
      className="flex w-full flex-col divide-y divide-hairline rounded-xl bg-card text-[13px] text-ink"
    >
      <button
        type="button"
        className="flex items-center justify-between gap-4 rounded-t-xl px-3 py-2.5 text-start hover:bg-ink/[0.06]"
        onClick={() => {
          onLeave();
          openBotSettings(dispatch, "voice");
        }}
      >
        <span className="text-[14px] font-medium leading-5">{t("call.screen.voice")}</span>
        <ChevronRight className="size-4 text-ink-tertiary rtl:-scale-x-100" aria-hidden="true" />
      </button>
      <VoicePlaybackRateSetting />
      <VoiceHearingSetting />
    </div>
  );
}
