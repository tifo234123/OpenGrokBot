import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { isPersonalityCreator } from "@/lib/personality-creator";
import { useShowThreads } from "@/lib/thread-preferences";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openBotRow } from "@/state/thread-navigation";
import { BotAvatar } from "./Avatar";
import { rowSelectedSurface } from "./SidebarRowMarkers";
import { SIMPLE_ROW_FOCUS } from "./SidebarSimpleTop";

/** The sidebar's top, above the person's own agents: the Personality Creator, on its own with no menu, since it can't be
 * renamed, archived or deleted. `icons`: the sidebar folded to its avatars. */
export function PersonalityCreatorRow({ icons, onOpened }: { icons: boolean; onOpened?: () => void }) {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const creator = useStoreSelector((state) => state.bots.find(isPersonalityCreator));
  const selected = useStoreSelector((state) => state.activeView === "chat" && state.selectedId === creator?.id);
  if (!creator) return null;
  const name = creator.name;
  const subtitle = t("personalityCreator.subtitle");
  const open = () => { openBotRow(dispatch, creator, showThreads, selected); onOpened?.(); };
  return (
    <div data-personality-creator className={cn("mb-1.5 border-b border-hairline/40 pb-1.5", icons && "flex justify-center")}>
      <button type="button" data-personality-creator-row onClick={open} aria-current={selected ? "page" : undefined}
        aria-label={icons ? `${name}, ${subtitle}` : undefined} title={icons ? name : undefined}
        className={cn("flex items-center rounded-xl text-left transition-colors duration-150", SIMPLE_ROW_FOCUS,
          icons ? "justify-center p-1" : "w-full gap-2.5 px-2 py-1.5", selected ? rowSelectedSurface : "hover:bg-ink/[0.06]")}>
        <BotAvatar bot={creator} size={icons ? 36 : 32} animated={false} />
        {!icons && (
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-medium leading-5 text-ink">{name}</span>
            <span className="block truncate text-[12px] leading-4 text-ink-secondary">{subtitle}</span>
          </span>
        )}
      </button>
    </div>
  );
}
