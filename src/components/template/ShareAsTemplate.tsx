import { LayoutTemplate, Share } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { askBot } from "@/lib/template-share";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { TEMPLATE_SHARE_MESSAGE } from "../../../shared/share-card";
import { SidebarPopoverMenu } from "../SidebarPopoverMenu";
import { useTeamName } from "../bot-access/ShareBotButton";

/** Simple mode's share icon at the end of a bot's chat header: one item, Share as template, which asks the bot in its
 * chat to make a template of itself. None for a bot this person may only look at, nor on a team, whose header Share holds
 * Publish. */
export function ShareAsTemplateButton({ bot }: { bot: Pick<Bot, "id" | "threadId" | "yourAccess"> }) {
  const dispatch = useStoreDispatch();
  const team = useTeamName();
  if (bot.yourAccess === "view" || team) return null;
  return (
    <SidebarPopoverMenu ariaLabel={t("template.simple.share")} triggerTitle={t("template.simple.share")} placement="below" align="end" triggerClassName="flex shrink-0 rounded-lg"
      items={[{ key: "share-template", label: t("template.simple.shareAsTemplate"), icon: <LayoutTemplate size={16} />,
        onSelect: () => askBot(dispatch, bot.id, bot.threadId, TEMPLATE_SHARE_MESSAGE) }]}
      renderTrigger={({ open }) => (
        <span data-share-template="" className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-secondary transition-colors duration-[120ms] hover:bg-ink/[0.06] hover:text-ink motion-reduce:transition-none", open && "bg-ink/[0.06] text-ink")}>
          <Share size={16} aria-hidden="true" />
        </span>
      )} />
  );
}
