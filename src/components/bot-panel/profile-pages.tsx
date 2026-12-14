import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExternalLink, Loader2, Pencil, Plus, Zap } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { imeComposing } from "@/lib/send-key";
import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { Bot } from "@/state/store";
import { BOT_PROFILE_LIMITS } from "../../../shared/bot-profile";
import { isPersonalityCreator } from "../../../shared/personality-creator";
import { SKILL_NAME_MAX } from "../../../shared/skill-md";
import { WRITTEN_SKILL_SOURCE, writtenSkillMd, writtenSkillProblem } from "../../../shared/written-skill";
import { connectAppFromBot } from "../AppGrantPrompt";
import { BotAvatar } from "../Avatar";
import { BotLiveVoiceSelect } from "../BotLiveVoiceSelect";
import { useMenuMotion } from "../MenuMotion";
import { nextMenuIndex } from "../SidebarPopoverMenu";
import { MENU_GUTTER, MENU_ICON, MENU_LABEL, MENU_ROW, MENU_SEPARATOR, MENU_SHEET, SIMPLE_MENU_META, SIMPLE_MENU_ROW } from "../menu-recipe";
import { VoiceHearingSetting } from "../VoiceHearingSetting";
import { VoicePlaybackRateSetting } from "../VoicePlaybackRateSetting";
import { ServiceIcon, type IconCard } from "../ServiceIcon";
import { useBotEditor } from "../bot-settings/BotEditorContext";
import { useManagedSkills, type ManagedSkill } from "../bot-settings/SkillsSection";
import { useSlackManagementUrl } from "../bot-settings/useSlackManagement";
import { AvatarEditorCard } from "./AvatarEditorCard";
import { useUnsavedChanges } from "./leave-guard";
import type { SimplePageId } from "./page-registry";
import type { PageContext } from "./pages";
import { Card, labelIconButtonCls, NavRow, rowCls, RowText } from "./rows";

const fieldCls = "w-full rounded-xl border border-hairline bg-inset px-3.5 text-[14px] text-ink outline-none placeholder:text-ink-tertiary focus:border-accent-border";
const primaryCls = "ui-button ui-button-lg ui-button-pill ui-button-primary";

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return <label htmlFor={htmlFor} className="mx-3.5 mb-2 mt-5 block text-[13px] font-semibold text-ink-secondary">{children}</label>;
}

function useCallVoiceProvider() {
  const live = useStoreSelector((s) => s.config?.live);
  return (bot: Bot) => bot.liveOverride?.provider ?? live?.provider;
}

export function EditBotPage({ bot, derived, onOpen }: PageContext & { onOpen: (page: SimplePageId) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const provider = useCallVoiceProvider()(bot);
  const commitName = () => {
    const next = draft?.trim();
    if (next && next !== bot.name) derived.patch({ name: next });
    setDraft(null);
  };
  const editAvatar = t("botPanel.avatar.edit");
  return (
    <div data-panel-edit-bot="" className="flex flex-col">
      <div className="flex justify-center pt-2">
        <button type="button" data-panel-edit-avatar aria-label={editAvatar} title={editAvatar} onClick={() => onOpen("avatar")} className="relative rounded-[22px]">
          <BotAvatar bot={bot} size={88} state={derived.activeState} />
          <span aria-hidden="true" className="absolute -bottom-1 -end-1 flex size-9 items-center justify-center rounded-full bg-menu text-ink ring-1 ring-ink/[0.08]">
            <Pencil size={16} />
          </span>
        </button>
      </div>

      <FieldLabel htmlFor="bot-edit-name">{t("botSettings.simple.name")}</FieldLabel>
      <input
        id="bot-edit-name"
        data-panel-edit-name
        dir="auto"
        value={draft ?? bot.name}
        maxLength={BOT_PROFILE_LIMITS.name}
        disabled={isPersonalityCreator(bot)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitName}
        onKeyDown={(event) => {
          if (imeComposing(event.nativeEvent)) { event.stopPropagation(); return; }
          if (event.key === "Enter") {
            event.preventDefault();
            commitName();
          } else if (event.key === "Escape" && draft !== null) {
            event.preventDefault();
            event.stopPropagation();
            setDraft(null);
          }
        }}
        className={cn(fieldCls, "h-11 disabled:opacity-50")}
      />

      <Card label={t("botProfile.edit.appearance")}>
        <NavRow data-panel-page="avatar" title={t("botProfile.avatar.title")} onClick={() => onOpen("avatar")} />
      </Card>

      <Card label={t("botProfile.edit.voiceCalls")} anchor="voice-calls">
        {provider !== "fish" && provider !== "elevenlabs" && (
          <div data-panel-row="call-voice" className={rowCls}>
            <BotLiveVoiceSelect
              bot={bot}
              gemini={provider === "gemini"}
              label={<RowText title={t("botProfile.edit.voice")} />}
              onChange={(liveVoice) => derived.patch({ liveVoice })}
            />
          </div>
        )}
        <VoicePlaybackRateSetting />
        <VoiceHearingSetting />
      </Card>
    </div>
  );
}

export function AvatarPage({ bot, derived }: PageContext) {
  return <AvatarEditorCard bot={bot} activeState={derived.activeState} onPatch={derived.patch} inline />;
}

const SLACK_CARD: IconCard = { logo: null, domain: "slack.com", label: "Slack", slug: "slack" };

export function SlackPage({ bot }: PageContext) {
  const dispatch = useStoreDispatch();
  const url = useSlackManagementUrl(bot.id);
  const [waiting, setWaiting] = useState(false);
  const openSlack = () => {
    if (!url) {
      connectAppFromBot(dispatch, bot.id);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    setWaiting(true);
  };
  return (
    <div data-panel-slack={waiting ? "waiting" : "start"} className="flex flex-col items-center px-2 pt-6 text-center">
      <ServiceIcon card={SLACK_CARD} className="size-16 rounded-[14px]" />
      {waiting ? <>
        <h4 className="mt-4 text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">{t("botProfile.slack.waitingTitle")}</h4>
        <p className="mt-2 text-[13px] leading-[18px] text-ink-secondary">{t("botProfile.slack.waitingBody")}</p>
        <div role="status" className="mt-6 flex w-full items-center gap-2.5 rounded-xl bg-composer px-3.5 py-3 text-start text-[14px] text-ink ring-1 ring-inset ring-ink/[0.06]">
          <Loader2 size={16} aria-hidden="true" className="shrink-0 animate-spin text-ink-secondary motion-reduce:animate-none" />
          {t("botProfile.slack.waiting")}
        </div>
        <button type="button" data-panel-action="slack-reopen" onClick={openSlack} className={cn(primaryCls, "mt-6 w-full")}>
          {t("botProfile.slack.reopen")}
          <ExternalLink size={16} aria-hidden="true" />
        </button>
        <button type="button" data-panel-action="slack-cancel" onClick={() => setWaiting(false)} className="ui-button ui-button-lg ui-button-pill ui-button-ghost mt-2 w-full">
          {t("common.cancel")}
        </button>
      </> : <>
        <h4 className="mt-4 text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink">{t("botProfile.slack.heading", { name: bot.name })}</h4>
        <p className="mt-1 text-[12px] leading-4 text-ink-tertiary">{t("botProfile.slack.uses")}</p>
        <p className="mt-3 text-[13px] leading-[18px] text-ink-secondary">{t("botProfile.slack.body", { name: bot.name })}</p>
        <button type="button" data-panel-action="slack-connect" onClick={openSlack} className={cn(primaryCls, "mt-6")}>
          {t("botProfile.slack.connect")}
        </button>
      </>}
    </div>
  );
}

/** A skill's command name from the name the person typed: "Weekly report" runs as /weekly-report. */
export function skillSlug(name: string): string {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, SKILL_NAME_MAX).replace(/-+$/, "");
}

/** The name the person typed for a skill written on the New skill page, which stores it as the description; null for
 * any other skill, whose description says what it does. */
export function typedSkillName(skill: Pick<ManagedSkill, "name" | "description" | "source">): string | null {
  const typed = skill.source === WRITTEN_SKILL_SOURCE ? skill.description.trim() : "";
  return typed && typed !== skill.name && skillSlug(typed) === skill.name ? typed : null;
}

const NAME_PROBLEM = {
  name: "botProfile.skills.nameProblem",
  reserved: "skills.write.problem.reserved",
  taken: "skills.write.problem.taken",
} as const;

interface SkillDraft {
  name: string;
  instructions: string;
}

const keptSkillDrafts = new Map<string, SkillDraft>();

/** A new skill's unsaved draft, for a panel that went without the person leaving it (the app took it away, or a save
 * failed after they left): it opens on the draft again. A draft the person discards is dropped. */
export function keptSkillDraft(botId: string): SkillDraft | undefined {
  return keptSkillDrafts.get(botId);
}

export function dropSkillDraft(botId: string): void {
  keptSkillDrafts.delete(botId);
}

export function NewSkillPage({ bot, onBack }: PageContext & { onBack: () => void }) {
  const { request: api } = useBotEditor();
  const skills = useManagedSkills(bot);
  const [name, setName] = useState(() => keptSkillDrafts.get(bot.id)?.name ?? "");
  const [instructions, setInstructions] = useState(() => keptSkillDrafts.get(bot.id)?.instructions ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const typed = Boolean(name.trim() || instructions.trim());
  const savingOrSaved = saving || saved;
  useUnsavedChanges(typed && !savingOrSaved);
  useEffect(() => {
    if (saved) onBack();
  }, [saved, onBack]);
  const keep = (draft: SkillDraft) => {
    if (draft.name.trim() || draft.instructions.trim()) keptSkillDrafts.set(bot.id, draft);
    else keptSkillDrafts.delete(bot.id);
  };

  const slug = skillSlug(name);
  const draft = { name: slug, description: name.trim(), instructions };
  const problem = writtenSkillProblem(draft, skills.skills.map((skill) => skill.name));
  const nameProblem = name.trim() && problem && problem in NAME_PROBLEM ? NAME_PROBLEM[problem as keyof typeof NAME_PROBLEM] : null;
  const ready = !problem && !saving;

  const save = async () => {
    if (!ready) return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/bots/${bot.id}/skill-template`, {
        method: "POST",
        body: JSON.stringify({ name: slug, description: "", warnings: [], source: WRITTEN_SKILL_SOURCE, text: writtenSkillMd(draft), enabled: true }),
      });
      keptSkillDrafts.delete(bot.id);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("skills.write.failed"));
      setSaving(false);
    }
  };

  return (
    <form
      data-panel-form="new-skill"
      className="flex flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div data-new-skill-intro="" className="flex flex-col items-center px-2 pt-4 text-center">
        <SkillTile />
        <h4 className="mt-4 text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">{t("botProfile.skills.newTitle")}</h4>
        <p className="mt-1.5 text-[15px] leading-[22px] text-ink-secondary">{t("botProfile.skills.intro", { name: bot.name })}</p>
      </div>
      <FieldLabel htmlFor="new-skill-name">{t("botSettings.simple.name")}</FieldLabel>
      <input
        id="new-skill-name"
        data-new-skill-name
        dir="auto"
        autoFocus
        value={name}
        maxLength={SKILL_NAME_MAX}
        placeholder={t("botProfile.skills.namePlaceholder")}
        aria-describedby="new-skill-name-hint"
        onChange={(event) => {
          setName(event.target.value);
          keep({ name: event.target.value, instructions });
        }}
        className={cn(fieldCls, "h-11")}
      />
      <p id="new-skill-name-hint" className={cn("mx-3.5 mt-1.5 min-h-4 text-[12px] leading-4", nameProblem ? "text-warning" : "text-ink-tertiary")}>
        {nameProblem ? t(nameProblem) : slug ? t("botProfile.skills.runsAs", { command: `/${slug}` }) : ""}
      </p>
      <FieldLabel htmlFor="new-skill-instructions">{t("skills.write.instructions")}</FieldLabel>
      <textarea
        id="new-skill-instructions"
        data-new-skill-instructions
        dir="auto"
        rows={9}
        value={instructions}
        placeholder={t("botProfile.skills.instructionsPlaceholder", { name: bot.name })}
        onChange={(event) => {
          setInstructions(event.target.value);
          keep({ name, instructions: event.target.value });
        }}
        className={cn(fieldCls, "resize-none py-3 leading-5")}
      />
      {error && <p role="alert" className="mx-3.5 mt-2 text-[13px] text-danger">{error}</p>}
      <button type="submit" data-panel-action="save-skill" disabled={!ready} className={cn(primaryCls, "mt-6 w-full")}>
        {saving ? t("skills.write.saving") : t("botProfile.skills.add")}
      </button>
    </form>
  );
}

export function AddSkillMenu({ pool, working, onWrite, onAdd, pill = false }: {
  pool: readonly { name: string; description: string }[];
  working: boolean;
  onWrite: () => void;
  onAdd: (name: string) => void;
  pill?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  usePopoverDismiss(open, rootRef, () => setOpen(false));
  const motion = useMenuMotion(open);
  const items = () => [...(rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];
  useEffect(() => {
    if (open) rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open]);
  const label = t("botProfile.skills.add");
  const pick = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (!open) return;
        if (event.key === "Tab") {
          setOpen(false);
          return;
        }
        const rows = items();
        const next = event.key === "Escape" ? null : nextMenuIndex(event.key, rows.findIndex((row) => row === document.activeElement), rows.length);
        if (event.key !== "Escape" && next === null) return;
        event.preventDefault();
        event.stopPropagation();
        if (next !== null) {
          rows[next]?.focus();
          return;
        }
        setOpen(false);
        triggerRef.current?.focus();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        data-panel-action="add-skill"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={pill ? undefined : label}
        title={pill ? undefined : label}
        onClick={() => setOpen((shown) => !shown)}
        className={pill ? "ui-button ui-button-lg ui-button-pill ui-button-primary" : labelIconButtonCls}
      >
        {pill ? label : <Plus size={14} aria-hidden="true" />}
      </button>
      {motion.shown && (
        <div role="menu" data-panel-add-skill-menu className={cn(MENU_SHEET, motion.className, "absolute top-full z-30 mt-1.5 w-64 text-start", pill ? "start-1/2 -translate-x-1/2 rtl:translate-x-1/2" : "end-0")}>
          <button type="button" role="menuitem" data-add-skill="write" onClick={() => pick(onWrite)} className={MENU_ROW}>
            <span className={MENU_GUTTER}><Pencil size={16} aria-hidden="true" className={MENU_ICON} /></span>
            {t("botProfile.skills.write")}
          </button>
          {pool.length === 0 ? (
            <button type="button" role="menuitem" data-add-skill="from-yours" disabled className={SIMPLE_MENU_ROW}>
              <span className={MENU_GUTTER}><Zap size={16} aria-hidden="true" className={MENU_ICON} /></span>
              <span className="min-w-0">
                <span className="block">{t("botProfile.skills.fromYours")}</span>
                <span className={SIMPLE_MENU_META}>{t("botProfile.skills.noneToAdd")}</span>
              </span>
            </button>
          ) : <>
            <div className={MENU_SEPARATOR} />
            <div className={MENU_LABEL}>{t("botProfile.skills.fromYours")}</div>
            {pool.map((skill) => (
              <button key={skill.name} type="button" role="menuitem" data-add-skill={skill.name} disabled={working} title={skill.description || undefined} onClick={() => pick(() => onAdd(skill.name))} className={MENU_ROW}>
                <span className={MENU_GUTTER}><Zap size={16} aria-hidden="true" className={MENU_ICON} /></span>
                <span className="min-w-0 truncate">{skill.name}</span>
              </button>
            ))}
          </>}
        </div>
      )}
    </div>
  );
}

function SkillTile() {
  return (
    <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-[14px] bg-composer text-ink-secondary ring-1 ring-inset ring-ink/[0.06]">
      <Zap size={28} />
    </span>
  );
}

export function SkillsEmpty({ bot, menu }: { bot: Bot; menu: ReactNode }) {
  return (
    <div data-panel-skills-empty="" className="flex flex-col items-center px-2 pb-2 pt-8 text-center">
      <SkillTile />
      <h4 className="mt-4 text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">{t("botProfile.skills.emptyTitle")}</h4>
      <p className="mt-1.5 text-[15px] leading-[22px] text-ink-secondary">{t("botProfile.skills.intro", { name: bot.name })}</p>
      <div className="mt-5">{menu}</div>
    </div>
  );
}
