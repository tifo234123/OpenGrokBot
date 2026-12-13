import type { Dispatch } from "react";
import { Check, Ghost, History } from "lucide-react";

import { chatOptions, type ChatOptions } from "@/lib/chat-options";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Action, Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { REPLY_STYLES, type ReplyStyle } from "../../shared/reply-style";
import { REPLY_STYLE_LABELS } from "./bot-settings/ReplyStyleField";
import { SidebarPopoverMenu, type SidebarMenuItem } from "./SidebarPopoverMenu";

/** A 1:1 chat's own choices; undefined in a room. */
export function useChatOptions(bot: Bot | undefined): ChatOptions | undefined {
  const newChat = useStoreSelector((state) => state.newChat);
  return bot ? chatOptions(bot, newChat) : undefined;
}

/** The reply style for this chat alone ("A") and History, beside the composer's field. A plain function, so a chat switch
 * mounts no component of its own for them. `className`: the look of the composer's other small round controls. */
export function composerChatOptions({ bot, options, className, dispatch }: { bot: Bot; options: ChatOptions; className: string; dispatch: Dispatch<Action> }) {
  const update = (patch: { temporary?: boolean; replyStyle?: ReplyStyle | null }) =>
    dispatch({ type: "updateTask", botId: bot.id, threadId: bot.threadId, patch });
  const botStyle: ReplyStyle = bot.replyStyle ?? "default";
  const styleName = (style: ReplyStyle) => t(REPLY_STYLE_LABELS[style][0]);
  const shown = options.replyStyle ?? botStyle;
  const own = options.replyStyle !== undefined && options.replyStyle !== botStyle;
  const mark = (checked: boolean) => (checked ? <Check size={14} aria-hidden="true" className="shrink-0 text-ink-secondary" /> : undefined);
  const items: SidebarMenuItem[] = [
    {
      key: "bot", label: t("composer.replyStyle.followBot", { name: bot.name }), note: t("composer.replyStyle.followBotHint", { style: styleName(botStyle) }),
      wrap: true, checked: options.replyStyle === undefined, trailing: mark(options.replyStyle === undefined), onSelect: () => update({ replyStyle: null }),
    },
    ...REPLY_STYLES.map((style, index): SidebarMenuItem => ({
      key: style, label: styleName(style), note: t(REPLY_STYLE_LABELS[style][1]), wrap: true, separatorBefore: index === 0,
      checked: options.replyStyle === style, trailing: mark(options.replyStyle === style), onSelect: () => update({ replyStyle: style }),
    })),
  ];
  const historyOn = !options.temporary;
  const locked = historyOn && !options.canTurnHistoryOff;
  const historyHint = locked ? t("composer.history.locked") : t(historyOn ? "composer.history.onHint" : "composer.history.offHint");
  return (
    <span data-composer-chat-options className="contents">
      <SidebarPopoverMenu
        items={items}
        width={288}
        ariaLabel={t("composer.replyStyle.menu")}
        triggerLabel={t("composer.replyStyle.button", { style: styleName(shown) })}
        triggerTitle={t("composer.replyStyle.button", { style: styleName(shown) })}
        triggerClassName={cn("flex shrink-0 items-center justify-center rounded-full", className, own && "text-accent")}
        renderTrigger={({ open }) => (
          <span data-composer-reply-style={options.replyStyle ?? "bot"} aria-hidden="true"
            className={cn("text-[14px] font-semibold leading-none", open && "text-ink")}>A</span>
        )}
      />
      <button
        type="button"
        data-composer-history={historyOn ? "on" : "off"}
        aria-pressed={historyOn}
        aria-disabled={locked || undefined}
        aria-label={t("composer.history.button")}
        title={historyHint}
        onClick={() => { if (!locked) update({ temporary: historyOn }); }}
        className={cn("flex shrink-0 items-center justify-center rounded-full", className, !historyOn && "text-accent", locked && "cursor-default opacity-60")}
      >
        {historyOn ? <History size={16} aria-hidden="true" /> : <Ghost size={16} aria-hidden="true" />}
      </button>
    </span>
  );
}
