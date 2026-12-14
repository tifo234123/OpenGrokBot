import { useState } from "react";
import { t } from "@/lib/i18n";
import { usePcFrame, usePcPointers, type PcPointers } from "@/lib/pc-screen";
import type { BotAvatarProps } from "../Avatar";
import { PcExpandedView } from "./PcExpandedView";
import { PcScreen } from "./PcScreen";

/** The bot's screen at the panel's width with its caption; hovering shows Open, and a click opens the full view. */
export function PcThumbnail({ botId, threadId, bot, still, pointers: givenPointers }: {
  botId: string;
  threadId?: string;
  bot: BotAvatarProps["bot"] & { name: string };
  still?: string | null;
  pointers?: PcPointers;
}) {
  const frame = usePcFrame(botId, threadId, still);
  const pointers = usePcPointers(botId, threadId, givenPointers);
  const [from, setFrom] = useState<DOMRect | null | undefined>(undefined);
  const caption = t("computer.screenOf", { name: bot.name });
  return (
    <figure className="pc-thumb" data-pc-thumbnail="">
      <PcScreen frame={frame} pointers={pointers} look={bot} pill compact onOpen={setFrom} openLabel={t("computer.pc.openAria", { name: bot.name })} className="pc-screen-thumb" />
      <figcaption dir="auto" className="pc-thumb-caption">{caption}</figcaption>
      {from !== undefined && (
        <PcExpandedView botId={botId} threadId={threadId} bot={bot} from={from} still={still} pointers={givenPointers} onClose={() => setFrom(undefined)} />
      )}
    </figure>
  );
}
