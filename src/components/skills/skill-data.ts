import { useCallback, useEffect, useState } from "react";
import { api } from "@/state/store";
import { t } from "@/lib/i18n";
import { WRITTEN_SKILL_SOURCE, writtenSkillMd } from "../../../shared/written-skill";
import { SKILL_NAME_MAX } from "../../../shared/skill-md";

export interface BotSkill {
  name: string;
  description: string;
  source: string;
  enabled: boolean;
  origin?: string;
  allBots?: boolean;
  canUseOnAllBots?: boolean;
}

export interface SkillDraft {
  name: string;
  description: string;
  instructions: string;
}

export type SkillKind = "private" | "allBots" | "library" | "other";

/** The line under a skill's name: whose it is. */
export function skillKind(skill: Pick<BotSkill, "origin" | "allBots" | "source">): SkillKind {
  if (skill.allBots) return "allBots";
  if (skill.origin === "library") return "library";
  if (!skill.origin || skill.origin === "private") return "private";
  return "other";
}

/** Only a skill the person wrote in the app is rewritten from the dialog; the rest come from somewhere that owns them. */
export const editableSkill = (skill: Pick<BotSkill, "source" | "origin">): boolean =>
  skill.source === WRITTEN_SKILL_SOURCE && (!skill.origin || skill.origin === "private");

const WRITTEN_PREAMBLE = "use what the user typed after the command.\n\n";

/** The instructions of a SKILL.md as the person reads them: without its frontmatter, and for a written command
 * without the lines the app adds before them. */
export function skillInstructions(text: string): string {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const written = body.indexOf(WRITTEN_PREAMBLE);
  return (written >= 0 ? body.slice(written + WRITTEN_PREAMBLE.length) : body).replace(/^\s*\n/, "").replace(/\s+$/, "");
}

export function skillSlug(name: string): string {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, SKILL_NAME_MAX).replace(/-+$/, "");
}

/** The name the person gave a written skill (kept as its description), else its command name. */
export function skillDisplayName(skill: Pick<BotSkill, "name" | "description" | "source">): string {
  const typed = skill.source === WRITTEN_SKILL_SOURCE ? skill.description.trim() : "";
  return typed && skillSlug(typed) === skill.name ? typed : skill.name;
}

export function sameDraft(a: SkillDraft, b: SkillDraft): boolean {
  return a.name.trim() === b.name.trim() && a.description.trim() === b.description.trim() && a.instructions.trim() === b.instructions.trim();
}

const skillPath = (botId: string, name: string) => `/api/bots/${encodeURIComponent(botId)}/skills/${encodeURIComponent(name)}`;

export function useBotSkill(botId: string, name: string) {
  const [skill, setSkill] = useState<BotSkill | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    try {
      const listing = await api<{ skills?: BotSkill[] }>(`/api/bots/${encodeURIComponent(botId)}/skills`);
      const found = listing.skills?.find((one) => one.name === name) ?? null;
      if (!found) throw new Error(t("skills.modal.missing"));
      const file = await api<{ text?: string }>(skillPath(botId, name));
      setSkill(found);
      setText(file.text ?? "");
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("skills.error.load"));
    }
  }, [botId, name]);
  useEffect(() => { void load(); }, [load]);
  return { skill, text, error, reload: load };
}

/** Writes an edited written skill: the old copy goes and the new one is installed under the name typed, enabled as it
 * was. If the new copy is refused, the old one is put back. */
export async function saveWrittenSkill(botId: string, skill: BotSkill, oldText: string, draft: SkillDraft): Promise<string> {
  const name = skillSlug(draft.name);
  const text = writtenSkillMd({ name, description: draft.description.trim() || draft.name.trim(), instructions: draft.instructions });
  const install = (body: string, skillName: string) => api(`/api/bots/${encodeURIComponent(botId)}/skill-template`, {
    method: "POST",
    body: JSON.stringify({ name: skillName, description: "", warnings: [], source: WRITTEN_SKILL_SOURCE, text: body, enabled: skill.enabled }),
  });
  await api(skillPath(botId, skill.name), { method: "DELETE" });
  try {
    await install(text, name);
  } catch (cause) {
    await install(oldText, skill.name).catch(() => undefined);
    throw cause;
  }
  return name;
}

export async function deleteSkill(botId: string, skill: BotSkill): Promise<void> {
  await api(`${skillPath(botId, skill.name)}${skill.allBots ? "/all-bots" : ""}`, { method: "DELETE" });
}

export async function publishToAllBots(botId: string, skill: BotSkill): Promise<void> {
  await api(`${skillPath(botId, skill.name)}/all-bots`, { method: "POST" });
}
