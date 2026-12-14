import { useRef, useState } from "react";
import { FolderDown, Loader2 } from "lucide-react";
import { botAccentStyle } from "@/lib/bot-accent";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Message } from "@/state/store";
import { MAUS_COLOR_NAMES, type MausColor } from "../../../shared/wire";
import type { TemplateCard } from "../../../shared/share-card";
import { CopyLinkButton, Face, TemplateNotes, useTemplateActions } from "../TemplateCard";
import { TemplateDetailsPopover } from "./TemplateDetails";

const PREVIEW_FACE = 72;
const PRIMARY = "template-card-button ui-button ui-button-pill ui-button-primary min-w-0 whitespace-nowrap";
const SECONDARY = "template-card-button ui-button ui-button-pill min-w-0 whitespace-nowrap";

export type TemplateBadge = "unpublished" | "publishing" | "published" | "failed" | "deleted";

/** The pill beside the card's name: a draft reads Unpublished, as a card that was never shared. */
export function templateBadge(status: TemplateCard["status"]): TemplateBadge {
  return status === "draft" ? "unpublished" : status === "gone" ? "deleted" : status;
}

const BADGE_TONE: Record<TemplateBadge, string> = {
  unpublished: "text-ink-secondary",
  publishing: "text-ink-secondary",
  published: "text-success",
  failed: "text-danger",
  deleted: "text-ink-tertiary",
};

function Badge({ status }: { status: TemplateCard["status"] }) {
  const badge = templateBadge(status);
  return (
    <span data-template-badge={badge} className={cn("template-card-badge flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-ink/[0.06] px-2 text-[12px] font-medium leading-4", BADGE_TONE[badge])}>
      {badge === "publishing"
        ? <Loader2 size={11} aria-hidden="true" className="template-card-spin" />
        : <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {t(`template.simple.badge.${badge}`)}
    </span>
  );
}

const colorOf = (value: string): MausColor => (MAUS_COLOR_NAMES as readonly string[]).includes(value) ? value as MausColor : "cyan";

/** Simple mode's template card: name and status, a picture of the bot on its colour, two lines about it, and Publish
 * (Copy link once published) beside View details. */
export function SimpleTemplateCard({ message, botId, threadId }: { message: Message; botId?: string; threadId?: string }) {
  const actions = useTemplateActions(message.template!);
  const { card, busy } = actions;
  const [details, setDetails] = useState(false);
  const detailsButton = useRef<HTMLButtonElement>(null);
  const lead = card.avatars[0];
  const published = card.status === "published" && card.link;
  const primary = card.status === "gone" ? null : published ? (
    <CopyLinkButton link={card.link!} className={PRIMARY} />
  ) : card.fallback ? (
    <button type="button" data-template-save onClick={() => void actions.save()} disabled={busy !== null} className={PRIMARY}>
      {busy === "save" ? <Loader2 size={14} aria-hidden="true" className="template-card-spin" /> : <FolderDown size={14} aria-hidden="true" className="shrink-0" />}<span className="truncate">{t("template.saveFolder")}</span>
    </button>
  ) : (
    <button type="button" data-template-publish onClick={() => void actions.publish()} title={t("template.simple.publishHint")}
      disabled={busy !== null || card.status === "publishing" || card.secret === true} className={PRIMARY}>
      {card.status === "publishing" && <Loader2 size={14} aria-hidden="true" className="template-card-spin" />}
      {t(card.status === "publishing" ? "template.simple.publishing" : card.status === "failed" ? "common.tryAgain" : "template.publish")}
    </button>
  );
  return (
    <div data-template-card={card.id} data-template-status={card.status} style={botAccentStyle(lead ? { color: colorOf(lead.color), mascotBodyColor: null } : undefined)}
      className="template-card w-[290px] max-w-full rounded-4xl bg-card p-3">
      <div className="flex min-w-0 items-center gap-2">
        <span dir="auto" className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-[22px] text-ink" title={card.name}>{card.name}</span>
        <Badge status={card.status} />
      </div>
      <div aria-hidden="true" className="template-card-preview mt-2.5 flex h-[136px] items-center justify-center rounded-xl">
        {lead && <Face avatar={lead} size={PREVIEW_FACE} />}
      </div>
      {card.tagline && <p dir="auto" className="mt-2.5 line-clamp-2 text-[13px] leading-[18px] text-ink-secondary" title={card.tagline}>{card.tagline}</p>}
      {card.status !== "gone" && <div className="mt-3 grid grid-cols-2 gap-2">
        {primary}
        <button ref={detailsButton} type="button" data-template-details aria-haspopup="dialog" aria-expanded={details}
          onClick={() => setDetails((open) => !open)} className={SECONDARY}>{t("template.simple.viewDetails")}</button>
      </div>}
      <TemplateNotes actions={actions} />
      {details && <TemplateDetailsPopover actions={actions} anchor={detailsButton.current} botId={botId} threadId={threadId} onClose={() => setDetails(false)} />}
    </div>
  );
}
