import { useState, type KeyboardEvent, type ReactNode } from "react";

import { t } from "@/lib/i18n";
import { requestNotificationPermission } from "@/lib/notify";
import { imeComposing } from "@/lib/send-key";
import { stateForBot } from "@/lib/mascot";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { BOT_PROFILE_LIMITS } from "../../../shared/bot-profile";
import { isPersonalityCreator } from "../../../shared/personality-creator";
import { BotAvatar } from "../Avatar";
import { Switch } from "../SettingsPrimitives";
import { patchBot, type BotPatch } from "../bot-settings/useBotSettingsDerived";

/** A label is a word or two under the bot's name, so the field stops well before the stored title's own limit. */
export const LABEL_MAX = 40;

function useDraft(current: string, save: (next: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? current,
    onChange: (next: string) => setDraft(next),
    commit: () => {
      if (draft !== null && draft !== current) save(draft);
      setDraft(null);
    },
    reset: () => setDraft(null),
  };
}

/** Simple's right-panel Settings: the bot's name, label, description and notifications, then where it works. */
export function SettingsView({ bot, children }: { bot: Bot; children?: ReactNode }) {
  const dispatch = useStoreDispatch();
  const patch = (next: BotPatch) => patchBot(dispatch, bot.id, next);
  const name = useDraft(bot.name, (next) => { if (next.trim()) patch({ name: next.trim() }); });
  const label = useDraft(bot.title, (next) => patch({ title: next.trim() }));
  const description = useDraft(bot.description, (next) => patch({ description: next }));
  const lineKeys = (draft: ReturnType<typeof useDraft>) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (imeComposing(event.nativeEvent)) return;
    if (event.key === "Enter") { event.preventDefault(); draft.commit(); }
    else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); draft.reset(); }
  };
  const toggleNotifications = () => {
    if (!bot.notifications) void requestNotificationPermission();
    patch({ notifications: !bot.notifications });
  };
  return (
    <div data-right-panel-view="settings" className="right-panel-push flex flex-col pt-2">
      <div className="flex justify-center py-2"><BotAvatar bot={bot} size={72} state={stateForBot(bot)} /></div>
      <label className="right-panel-label mt-4" htmlFor="right-panel-name">{t("rightPanel.settings.name")}</label>
      <input id="right-panel-name" data-right-panel-field="name" dir="auto" className="right-panel-field" maxLength={BOT_PROFILE_LIMITS.name}
        disabled={isPersonalityCreator(bot)} value={name.value} onChange={(event) => name.onChange(event.target.value)} onBlur={name.commit} onKeyDown={lineKeys(name)} />
      <label className="right-panel-label mt-4" htmlFor="right-panel-label">{t("rightPanel.settings.label")}</label>
      <input id="right-panel-label" data-right-panel-field="label" dir="auto" className="right-panel-field" maxLength={LABEL_MAX}
        placeholder={t("rightPanel.settings.labelPlaceholder")} value={label.value} onChange={(event) => label.onChange(event.target.value)} onBlur={label.commit} onKeyDown={lineKeys(label)} />
      <label className="right-panel-label mt-4" htmlFor="right-panel-description">{t("rightPanel.settings.description")}</label>
      <textarea id="right-panel-description" data-right-panel-field="description" dir="auto" rows={5} className="right-panel-field resize-none" maxLength={BOT_PROFILE_LIMITS.description}
        value={description.value} onChange={(event) => description.onChange(event.target.value)} onBlur={description.commit} />
      <div data-right-panel-notifications="" className="right-panel-box mt-5 flex items-center gap-3 px-3 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold leading-5 text-ink">{t("rightPanel.settings.notifications")}</span>
          <span id="right-panel-notifications-hint" className="block text-[12px] leading-4 text-ink-tertiary">{t("rightPanel.settings.notificationsHint")}</span>
        </span>
        <Switch checked={bot.notifications} aria-label={t("rightPanel.settings.notifications")} aria-describedby="right-panel-notifications-hint" onClick={toggleNotifications} className="bot-accent-switch" />
      </div>
      {children}
    </div>
  );
}
