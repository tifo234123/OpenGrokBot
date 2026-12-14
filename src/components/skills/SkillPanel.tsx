import { useId, useState } from "react";
import { ChevronDown, ChevronLeft, FileText, Link2, Loader2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { SidebarPopoverMenu } from "../SidebarPopoverMenu";
import {
  deleteSkill, editableSkill, publishToAllBots, sameDraft, saveWrittenSkill, skillDisplayName, skillInstructions, skillKind, useBotSkill,
  type SkillDraft,
} from "./skill-data";
import "@/styles/plugins.css";

const KIND_LABEL = {
  private: "skills.modal.private",
  allBots: "skills.modal.allBots",
  library: "skills.modal.library",
  other: "skills.modal.other",
} as const;

/** One skill, read and edited in a dialog: its header, who it belongs to, Publish, Delete and the three fields. */
export function SkillPanel({ botId, name, onBack, onClose, onRenamed }: {
  botId: string;
  name: string;
  onBack?: () => void;
  onClose: () => void;
  onRenamed?: (name: string) => void;
}) {
  const { skill, text, error: loadError, reload } = useBotSkill(botId, name);
  const [edit, setDraft] = useState<SkillDraft | null>(null);
  const [working, setWorking] = useState<"" | "save" | "delete" | "publish">("");
  const [error, setError] = useState("");
  const ids = useId();
  const saved: SkillDraft | null = skill && text !== null
    ? { name: skillDisplayName(skill), description: skill.description, instructions: skillInstructions(text) }
    : null;
  const draft = edit ?? saved;
  const editable = skill ? editableSkill(skill) : false;
  const changed = Boolean(draft && saved && !sameDraft(draft, saved));
  const valid = Boolean(draft?.name.trim() && draft.instructions.trim());

  const run = async (kind: "save" | "delete" | "publish", action: () => Promise<void>) => {
    if (working) return;
    setWorking(kind);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("skills.error.update"));
    } finally {
      setWorking("");
    }
  };
  const save = () => run("save", async () => {
    if (!skill || !draft || text === null) return;
    const next = await saveWrittenSkill(botId, skill, text, draft);
    setDraft(null);
    if (next !== name) onRenamed?.(next);
    else await reload();
  });
  const remove = () => run("delete", async () => {
    if (!skill) return;
    await deleteSkill(botId, skill);
    (onBack ?? onClose)();
  });
  const publish = () => run("publish", async () => {
    if (!skill) return;
    await publishToAllBots(botId, skill);
    await reload();
  });

  const title = skill ? skillDisplayName(skill) : name;
  const field = "skill-field px-3.5 py-2.5 placeholder:text-ink-tertiary";
  return (
    <form data-skill-panel={name} className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => { event.preventDefault(); if (changed && valid) void save(); }}>
      <div className="relative flex h-14 shrink-0 items-center gap-2 px-4">
        {onBack ? (
          <button type="button" data-apps-back="" onClick={onBack} aria-label={t("apps.simple.back")}
            className="relative z-10 flex size-8 items-center justify-center rounded-full text-ink-secondary transition-colors duration-100 hover:bg-ink/[0.06] hover:text-ink">
            <ChevronLeft size={18} aria-hidden="true" className="rtl:-scale-x-100" />
          </button>
        ) : <span className="size-8" />}
        <h2 id={`${ids}-title`} className="absolute inset-x-14 truncate text-center text-[15px] font-medium leading-5 text-ink">{title}</h2>
        <button type="button" data-tour="apps-close" onClick={onClose} aria-label={t("skills.modal.close")}
          className="relative z-10 ms-auto flex size-8 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-100 hover:bg-ink/[0.06] hover:text-ink">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="apps-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-6">
        {!skill || !draft ? (
          <div className="flex min-h-40 items-center justify-center text-[14px] text-ink-tertiary">
            {loadError ? <p role="alert" className="text-danger">{loadError}</p> : <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-label={t("skills.modal.loading")} />}
          </div>
        ) : (
          <>
            <div data-skill-top="" className="flex items-start gap-3 pt-2">
              <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-ink/[0.07] text-ink-secondary">
                <FileText size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <div dir="auto" className="truncate text-[17px] font-semibold leading-6 text-ink">{title}</div>
                <div className="apps-muted text-[14px] leading-5">{t(KIND_LABEL[skillKind(skill)])}</div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {(skill.canUseOnAllBots || skill.allBots) && (
                  <SidebarPopoverMenu
                    placement="below"
                    align="end"
                    triggerClassName=""
                    ariaLabel={t("skills.modal.publish")}
                    items={[{ key: "all-bots", label: skill.allBots ? t("skills.modal.onAllBots") : t("skills.allBots.use"), disabled: Boolean(skill.allBots), checked: Boolean(skill.allBots), onSelect: () => void publish() }]}
                    renderTrigger={() => (
                      <span data-skill-publish="" className="apps-pill" data-tone="field">
                        {working === "publish" ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
                        {t("skills.modal.publish")}
                        <ChevronDown size={14} aria-hidden="true" />
                      </span>
                    )}
                  />
                )}
                {skillKind(skill) !== "library" && skillKind(skill) !== "other" && (
                  <button type="button" data-skill-delete="" onClick={() => void remove()} disabled={Boolean(working)} className="apps-pill skill-delete">
                    {working === "delete" && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                    {t("skills.modal.delete")}
                  </button>
                )}
              </div>
            </div>
            {skill.description && skill.description !== title && (
              <p dir="auto" className="apps-muted mt-4 text-[15px] leading-[22px]">{skill.description}</p>
            )}
            <label htmlFor={`${ids}-name`} className="mt-6 block pb-1.5 text-[13px] font-medium leading-[18px] text-ink-secondary">{t("skills.modal.name")}</label>
            <input id={`${ids}-name`} data-skill-name="" dir="auto" readOnly={!editable} value={draft.name} maxLength={64}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={cn(field, "h-10 py-0")} />
            <label htmlFor={`${ids}-description`} className="mt-4 block pb-1.5 text-[13px] font-medium leading-[18px] text-ink-secondary">{t("skills.modal.description")}</label>
            <input id={`${ids}-description`} data-skill-description="" dir="auto" readOnly={!editable} value={draft.description} maxLength={1024}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })} className={cn(field, "h-10 truncate py-0")} />
            <label htmlFor={`${ids}-instructions`} className="mt-4 block pb-1.5 text-[13px] font-medium leading-[18px] text-ink-secondary">{t("skills.write.instructions")}</label>
            <textarea id={`${ids}-instructions`} data-skill-instructions="" dir="auto" readOnly={!editable} value={draft.instructions} rows={14}
              onChange={(event) => setDraft({ ...draft, instructions: event.target.value })}
              className={cn(field, "apps-scroll min-h-[280px] flex-1 resize-none font-mono text-[14px] leading-[21px]")} />
            {!editable && <p className="mt-2 text-[12px] leading-4 text-ink-tertiary">{t("skills.modal.readOnly")}</p>}
            {error && <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p>}
          </>
        )}
      </div>
      {skill && editable && (
        <div className="flex shrink-0 justify-end px-6 pb-5 pt-3">
          <button type="submit" data-skill-save="" disabled={!changed || !valid || Boolean(working)}
            className="inline-flex h-8 items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-medium leading-5 text-app transition-opacity duration-100 disabled:opacity-40">
            {working === "save" && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            {t("skills.modal.save")}
          </button>
        </div>
      )}
    </form>
  );
}
