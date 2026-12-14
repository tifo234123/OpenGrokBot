import { Monitor } from "lucide-react";
import { useMemo, useState } from "react";
import { t } from "@/lib/i18n";
import { useStoreSelector } from "@/state/store-select";
import { PcExpandedView } from "./PcExpandedView";

/** The bot's name and mascot as the full view and the pointers draw them. */
export function usePcLook(botId: string) {
  const bot = useStoreSelector((state) => state.bots.find((one) => one.id === botId));
  const look = useMemo(() => ({ name: bot?.name ?? "", color: bot?.color ?? "blue", avatarUrl: bot?.avatarUrl, mascotBody: bot?.mascotBody, mascotBodyColor: bot?.mascotBodyColor, mascotFaceColor: bot?.mascotFaceColor }),
    [bot?.name, bot?.color, bot?.avatarUrl, bot?.mascotBody, bot?.mascotBodyColor, bot?.mascotFaceColor]);
  return { look, threadId: bot?.threadId };
}

/** Simple mode's header entry to the bot's computer: always there, and it opens the full view rather than the panel. */
export function PcHeaderButton({ botId }: { botId: string }) {
  const { look, threadId } = usePcLook(botId);
  const [from, setFrom] = useState<DOMRect | null | undefined>(undefined);
  const label = t("computer.pc.openAria", { name: look.name });
  return (
    <>
      <button
        type="button"
        data-testid="pc-header-screen"
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-ink-tertiary hover:bg-raised hover:text-ink-secondary"
        aria-label={label}
        title={label}
        onClick={(event) => setFrom(event.currentTarget.getBoundingClientRect())}
      >
        <Monitor size={14} aria-hidden="true" />
      </button>
      {from !== undefined && <PcExpandedView botId={botId} threadId={threadId} bot={look} from={from} onClose={() => setFrom(undefined)} />}
    </>
  );
}
