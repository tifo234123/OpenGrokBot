import { useEffect, useRef, useState } from "react";
import { api, type Bot } from "@/state/store";
import { skillKind, type BotSkill } from "../skills/skill-data";

export interface PrivateSkill {
  bot: Pick<Bot, "id" | "name">;
  skill: BotSkill;
}

/** The skills each bot was given in this app, its own and not shared: what the Manage view lists as private. */
export function usePrivateSkills(bots: readonly Bot[], reload = 0): PrivateSkill[] | null {
  const [skills, setSkills] = useState<PrivateSkill[] | null>(null);
  const latest = useRef(bots);
  latest.current = bots;
  const key = bots.map((bot) => bot.id).join();
  useEffect(() => {
    let alive = true;
    const shown = latest.current.filter((bot) => !bot.hidden);
    void Promise.all(shown.map((bot) => api<{ skills?: BotSkill[] }>(`/api/bots/${encodeURIComponent(bot.id)}/skills`)
      .then((answer) => (answer.skills ?? []).filter((skill) => skillKind(skill) === "private").map((skill) => ({ bot: { id: bot.id, name: bot.name }, skill })))
      .catch(() => [] as PrivateSkill[])))
      .then((lists) => { if (alive) setSkills(lists.flat()); });
    return () => { alive = false; };
  }, [key, reload]);
  return skills;
}
