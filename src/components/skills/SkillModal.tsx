import { useRef, useSyncExternalStore } from "react";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { SkillPanel } from "./SkillPanel";
import "@/styles/plugins.css";

export interface OpenSkill {
  botId: string;
  name: string;
}

let current: OpenSkill | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const listener of listeners) listener(); };

export function openSkill(skill: OpenSkill | null): void {
  current = skill;
  notify();
}

export function useOpenSkill(): OpenSkill | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => current, () => null);
}

/** The skill dialog a skill link in a chat line opens, over the whole window. */
export function SkillModalHost() {
  const open = useOpenSkill();
  return open ? <SkillModal key={`${open.botId}:${open.name}`} skill={open} onClose={() => openSkill(null)} /> : null;
}

export function SkillModal({ skill, onClose }: { skill: OpenSkill; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  return (
    <div className="apps-ui fixed inset-0 z-50 flex items-center justify-center" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div aria-hidden="true" className="apps-scrim pointer-events-none absolute inset-0" />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={skill.name} tabIndex={-1} data-skill-modal=""
        className="apps-modal relative flex flex-col overflow-hidden focus:outline-none">
        <SkillPanel botId={skill.botId} name={skill.name} onClose={onClose} onRenamed={(name) => openSkill({ botId: skill.botId, name })} />
      </div>
    </div>
  );
}
