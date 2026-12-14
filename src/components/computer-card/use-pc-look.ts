import { useMemo } from "react";
import { useStoreSelector } from "@/state/store-select";

/** The bot's name and mascot as the full view and the pointers draw them. */
export function usePcLook(botId: string) {
  const bot = useStoreSelector((state) => state.bots.find((one) => one.id === botId));
  const look = useMemo(() => ({ name: bot?.name ?? "", color: bot?.color ?? "blue", avatarUrl: bot?.avatarUrl, mascotBody: bot?.mascotBody, mascotBodyColor: bot?.mascotBodyColor, mascotFaceColor: bot?.mascotFaceColor }),
    [bot?.name, bot?.color, bot?.avatarUrl, bot?.mascotBody, bot?.mascotBodyColor, bot?.mascotFaceColor]);
  return { look, threadId: bot?.threadId };
}
