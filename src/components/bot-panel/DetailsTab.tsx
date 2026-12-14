import type { ReactNode } from "react";
import { ChevronRight, Clock, LibraryBig, Monitor, Slack, Sparkles, Zap, type LucideIcon } from "lucide-react";

import { useAiSwitchPanelThread } from "@/lib/ai-switch";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { requestNotificationPermission } from "@/lib/notify";
import { currentTaskBot, type Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { EffortRow, ModelPicker } from "../ModelPicker";
import type { useBotSettingsDerived } from "../bot-settings/useBotSettingsDerived";
import { Switch } from "../SettingsPrimitives";
import { useOpenComputer } from "./ComputerTab";
import { BotConversations } from "./Conversations";
import type { SimplePageId } from "./page-registry";
import { useSkillsOn } from "./Keeps";
import { TryAsking } from "./TryAsking";
import { panelTabStackCls, RowIcon, rowCls, RowText } from "./rows";

type Derived = ReturnType<typeof useBotSettingsDerived>;

/** Bot settings show and change the bot's own model and reasoning, which new conversations and rooms run on; the chat
 * header picks them for one conversation. A "Switch AI" from a conversation's rescue row opens the picker for that
 * conversation until the person picks, and the pick still sets the bot's model: a room never reads a conversation's. */
export function ModelRows({ bot, show }: { bot: Bot; show: "model" | "reasoning" }) {
  const switching = useAiSwitchPanelThread(bot.id);
  if (show === "reasoning") return <EffortRow bot={bot} className="px-1 [&>*:first-child]:mt-0" />;
  return (
    <div data-panel-row="model" className={rowCls}>
      <ModelPicker
        key={switching ?? "bot"}
        bot={switching ? currentTaskBot(bot, switching) : bot}
        contained
        setsBotModel
        threadId={switching}
        label={<span className="flex shrink-0 items-center gap-2.5"><RowIcon icon={Sparkles} /><RowText title={t("model.simple.model")} /></span>}
      />
    </div>
  );
}

const groupCls = "overflow-hidden rounded-2xl bg-composer ring-1 ring-inset ring-ink/[0.06]";

function ProfileGroup({ label, anchor, children }: { label?: string; anchor: string; children: ReactNode }) {
  return (
    <section data-panel-card={anchor}>
      {label && <h4 className="mx-4 mb-2 text-[13px] leading-[18px] text-ink-tertiary">{label}</h4>}
      <div className={groupCls}>{children}</div>
    </section>
  );
}

/** A row of the profile's groups: the line between two rows starts at the text, not at the icon. */
function ProfileRow({ icon: Icon, title, value, onClick, ...rest }: {
  icon: LucideIcon;
  title: string;
  value?: ReactNode;
  onClick: () => void;
  "data-panel-row"?: string;
  "data-panel-page"?: string;
  "data-panel-action"?: string;
}) {
  return (
    <button type="button" {...rest} onClick={onClick} className="flex w-full items-center gap-3.5 ps-4 text-start hover:bg-ink/[0.03] active:bg-ink/[0.05]">
      <Icon size={18} aria-hidden="true" className="shrink-0 text-ink-secondary" />
      <span className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2 border-t border-ink/[0.06] pe-3.5 [:first-child>&]:border-t-0">
        <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{title}</span>
        {value !== undefined && <span className="min-w-0 max-w-[50%] truncate text-[15px] text-ink-secondary tabular-nums">{value}</span>}
        <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ink-tertiary rtl:-scale-x-100" />
      </span>
    </button>
  );
}

export function DetailsTab({ bot, derived, onOpen, onLibrary }: {
  bot: Bot;
  derived: Derived;
  onOpen: (page: SimplePageId) => void;
  onLibrary: () => void;
}) {
  const openComputer = useOpenComputer(bot);
  const skillsOn = useSkillsOn(bot);
  const activeRoutines = derived.botRoutines.filter((routine) => routine.enabled).length;
  const routinesMissing = useStoreSelector((s) => Boolean(s.config?.routinesUnreadable) || s.routinesLoadState === "error") && derived.botRoutines.length === 0;
  const toggleNotifications = () => {
    const enabled = !bot.notifications;
    if (enabled) void requestNotificationPermission();
    derived.patch({ notifications: enabled });
  };
  const notifications = t("voice.notifications.title");
  return (
    <div data-panel-tabpanel="details" className="flex flex-col gap-6">
      <ProfileGroup anchor="profile">
        <ProfileRow data-panel-row="library" icon={LibraryBig} title={t("botPanel.tab.library")} onClick={onLibrary} />
        <ProfileRow
          data-panel-action="open-computer"
          icon={Monitor}
          title={t("botPanel.tab.computer")}
          value={t(bot.busy ? "mapComputer.state.working" : "mapComputer.state.idle")}
          onClick={() => openComputer()}
        />
      </ProfileGroup>
      <ProfileGroup label={t("botProfile.configure")} anchor="configure">
        <ProfileRow data-panel-page="slack" icon={Slack} title={t("botProfile.slack.title")} onClick={() => onOpen("slack")} />
        <ProfileRow
          data-panel-page="routines"
          icon={Clock}
          title={t("botSettings.simple.routines")}
          value={routinesMissing ? <span data-panel-routines-failed="">{t("botProfile.routinesFailed")}</span> : t("botProfile.routinesActive", { count: activeRoutines })}
          onClick={() => onOpen("routines")}
        />
        <ProfileRow
          data-panel-page="skills"
          icon={Zap}
          title={t("botSettings.simple.skills")}
          value={skillsOn === null ? undefined : skillsOn > 0 ? skillsOn : t("botPanel.none")}
          onClick={() => onOpen("skills")}
        />
      </ProfileGroup>
      <section data-panel-card="notifications">
        <div data-panel-row="notifications" className={cn(groupCls, "flex min-h-[52px] items-center gap-3 px-4")}>
          <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{notifications}</span>
          <Switch
            checked={bot.notifications}
            aria-label={notifications}
            aria-describedby="bot-notifications-hint"
            onClick={toggleNotifications}
            className="bot-accent-switch"
          />
        </div>
        <p id="bot-notifications-hint" className="mx-4 mt-2 text-[13px] leading-[18px] text-ink-tertiary">{t("botProfile.notificationsHint")}</p>
      </section>
      <div className={panelTabStackCls}>
        <BotConversations bot={bot} onOpen={onOpen} />
        <TryAsking bot={bot} />
      </div>
    </div>
  );
}
