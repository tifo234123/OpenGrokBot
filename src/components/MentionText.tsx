import { Fragment, type CSSProperties } from "react";
import { mentionClassName, mentionRanges, type MentionPeer, type MentionPerson } from "@/lib/mentions";
import { BotAvatar } from "./Avatar";

/** `faces`: a tagged bot is a chip with its face over the @ (Simple mode), in the field and in the sent words alike. */
export function MentionText({ text, peers, everyone = false, person, faces = false }: {
  text: string; peers: readonly MentionPeer[]; everyone?: boolean; person?: MentionPerson; faces?: boolean;
}) {
  let end = 0;
  const parts = mentionRanges(text, peers, everyone, person).map((range) => {
    const prefix = text.slice(end, range.start);
    end = range.end;
    const style = range.color ? { "--mention-color": range.color } as CSSProperties : undefined;
    const name = text.slice(range.start + 1, range.end);
    const bot = faces && !range.person && !range.you ? peers.find((peer) => !peer.person && peer.color && peer.name.toLowerCase() === name.toLowerCase()) : undefined;
    return <Fragment key={range.start}>{prefix}<span className={mentionClassName(range)} data-chip={bot ? "" : undefined} style={style}>{bot ? (
      <><span className="mention-at">@<span className="mention-face"><BotAvatar bot={{ name: bot.name, color: bot.color! }} state="happy" size={14} motion="none" motionKey={0} animated={false} /></span></span>{name}</>
    ) : text.slice(range.start, range.end)}</span></Fragment>;
  });
  return <>{parts}{text.slice(end)}</>;
}
