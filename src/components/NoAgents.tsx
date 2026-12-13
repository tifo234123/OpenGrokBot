import type { CSSProperties } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { MAUS_COLORS, type MausColor } from "@/lib/mascot";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { Bot } from "@/state/store";
import type { GlossBodyId } from "../../shared/gloss-bodies";
import { isPersonalityCreator } from "../../shared/personality-creator";
import { MausAvatar } from "./Avatar";

const FACES: ReadonlyArray<readonly [GlossBodyId, MausColor]> = [["pebble", "green"], ["droplet", "blue"], ["softstar", "orange"]];
const ADD = "ui-button ui-button-primary inline-flex items-center justify-center rounded-full";

/** No agent of the person's own to show: archived ones, ones moved to another place and the built-in Personality Creator
 * don't count. */
export function noAgentsYet(bots: ReadonlyArray<Pick<Bot, "hidden" | "movedTo"> & { id?: string }>): boolean {
  return !bots.some((bot) => !bot.hidden && !bot.movedTo && !isPersonalityCreator(bot));
}

/** Whether to offer Add agent: the server lets an owner or admin add one, and a Team Cloud's member. Still unknown
 * (`null`) offers it, as the sidebar does. */
export function canAddAgent(ownerOrAdmin: boolean | null, team: unknown): boolean {
  return ownerOrAdmin !== false || Boolean(team);
}

/** The chat's place while there is no bot yet: one way forward, Add agent, for a session allowed to add one. */
export function NoAgents() {
  const dispatch = useStoreDispatch();
  const allowed = canAddAgent(useOwnerOrAdmin(), useStoreSelector((s) => s.config?.team));
  return (
    <div data-no-agents className="flex flex-col items-center gap-3 px-6 text-center">
      <div aria-hidden="true" className="flex items-end gap-2 pb-1">
        {FACES.map(([body, color], index) => (
          <span key={body} data-mascot-idle="" className="mascot-pop flex" style={{ "--mascot-delay": `${index * 90}ms` } as CSSProperties}>
            <MausAvatar bodyId={body} color={color} bodyColor={MAUS_COLORS[color]} size={index === 1 ? 56 : 44} animated={false} trackPointer={false} />
          </span>
        ))}
      </div>
      <h1 className="text-[17px] font-semibold text-ink">{t("addAgent.empty.title")}</h1>
      {allowed && <>
        <p className="max-w-[300px] text-[13px] leading-[18px] text-ink-secondary">{t("addAgent.empty.body")}</p>
        <button type="button" data-add-agent="main" onClick={() => dispatch({ type: "newBot" })} className={cn(ADD, "ui-button-lg mt-1 gap-1.5")}>
          <Plus size={16} aria-hidden="true" />{t("addAgent.title")}
        </button>
      </>}
    </div>
  );
}

/** The sidebar's list while there is no bot yet; folded to its avatars, just the round button. */
export function SidebarNoAgents({ icons }: { icons: boolean }) {
  const dispatch = useStoreDispatch();
  const add = () => dispatch({ type: "newBot" });
  if (icons) {
    return (
      <button type="button" data-add-agent="sidebar" onClick={add} aria-label={t("addAgent.title")} title={t("addAgent.title")}
        className={cn(ADD, "mx-auto mt-2 size-9 p-0")}>
        <Plus size={18} aria-hidden="true" />
      </button>
    );
  }
  return (
    <div data-no-agents="sidebar" className="flex flex-col items-center gap-3 px-3 py-6 text-center">
      <p className="text-[13px] leading-[18px] text-ink-secondary">{t("addAgent.empty.title")}</p>
      <button type="button" data-add-agent="sidebar" onClick={add} className={cn(ADD, "ui-button-md gap-1.5 px-4")}>
        <Plus size={15} aria-hidden="true" />{t("addAgent.title")}
      </button>
    </div>
  );
}
