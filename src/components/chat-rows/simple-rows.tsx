import type { PeerLine } from "@/lib/peer-message";
import type { Bot } from "@/state/store";
import type { MessageMenuItem } from "../MessageActions";
import { MessageFromLine } from "./EventLine";

/** Simple mode's message menu leaves Reply out: it is a button beside the bubble there. */
export const copyOnly = (items: MessageMenuItem[]): MessageMenuItem[] => items.filter((item) => item.key !== "reply");

export function PeerFromLine({ peer, bots, entering }: { peer: PeerLine; bots: readonly Bot[]; entering?: boolean }) {
  const author = bots.find((bot) => bot.id === peer.botId) ?? bots.find((bot) => bot.name === peer.name);
  return <div className="mb-2 flex w-full"><MessageFromLine bot={author} name={peer.name} color={author?.color} entering={entering} /></div>;
}
