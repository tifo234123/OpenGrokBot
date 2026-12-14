import { useState } from "react";
import { Plus } from "lucide-react";

import { t } from "@/lib/i18n";
import type { Routine } from "@/lib/routines";
import type { Bot } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { RoutineEditor } from "../RoutinesPage";
import { RoutineList } from "../routines/RoutineList";
import type { useBotSettingsDerived } from "../bot-settings/useBotSettingsDerived";
import { headerIconButtonCls } from "./rows";

type Editing = Routine | "new" | null;

function BotRoutineEditor({ bot, editing, onClose }: { bot: Bot; editing: Editing; onClose: () => void }) {
  if (!editing) return null;
  return <RoutineEditor key={bot.id} routine={editing === "new" ? undefined : editing} bots={[bot]} lockedBotId={bot.id} onClose={onClose} />;
}

function useToggleRoutine() {
  const dispatch = useStoreDispatch();
  return (routine: Routine) => dispatch({ type: "updateRoutine", routineId: routine.id, patch: { enabled: !routine.enabled } });
}

export function NewRoutineButton({ onClick }: { onClick: () => void }) {
  const label = t("routines.newRoutine");
  return (
    <button type="button" data-panel-action="new-routine" aria-label={label} title={label} onClick={onClick} className={headerIconButtonCls}>
      <Plus size={16} aria-hidden="true" />
    </button>
  );
}

export function RoutinesPage({ bot, derived, adding = false, onAdding }: {
  bot: Bot;
  derived: ReturnType<typeof useBotSettingsDerived>;
  adding?: boolean;
  onAdding?: (open: boolean) => void;
}) {
  const state = useStoreSelector((s) => ({ config: s.config, routineRuns: s.routineRuns, routinesLoadState: s.routinesLoadState }), sameFields), dispatch = useStoreDispatch();
  const toggle = useToggleRoutine();
  const routines = derived.botRoutines;
  const [editing, setEditing] = useState<Editing>(null);
  const loading = state.routinesLoadState === "loading" && routines.length === 0;
  const failed = state.routinesLoadState === "error" || Boolean(state.config?.routinesUnreadable);
  return (
    <>
      {routines.length === 0 && !loading && !failed
        ? <p data-panel-routines-empty="" className="mx-auto max-w-[300px] px-2 pt-16 text-center text-[13px] leading-[18px] text-ink-secondary">{t("botPanel.routines.empty")}</p>
        : <><RoutineList
            routines={[...routines]}
            runs={state.routineRuns}
            pausedBots={state.config?.pausedBots}
            heldBots={state.config?.heldBots}
            loading={loading}
            error={state.routinesLoadState === "error"}
            unreadable={state.config?.routinesUnreadable}
            onOpen={setEditing}
            onLogs={(routine) => dispatch({ type: "showRoutines", section: "logs", botId: bot.id, routineId: routine.id })}
            onToggle={toggle}
          />
          <p className="mx-1 text-[13px] leading-normal text-ink-secondary">{t("botPanel.routines.ask", { name: bot.name })}</p>
        </>}
      <BotRoutineEditor bot={bot} editing={adding ? "new" : editing} onClose={() => { setEditing(null); onAdding?.(false); }} />
    </>
  );
}
