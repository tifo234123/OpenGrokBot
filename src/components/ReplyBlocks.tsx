import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { ReplyBlock } from "@/lib/formatted-reply";
import { SIMPLE_BOT_BUBBLE } from "./chat-bubble";

/** Simple mode's reply with tables, in the order it was written: its prose in bubbles and each table as a bubble of its
 * own, as one run. A table bubble may grow to the message's card width so its columns show. The hover tray sits
 * beside the run. */
export function ReplyBlocks({ blocks, citation, tray, render }: {
  blocks: readonly ReplyBlock[];
  citation: { messageId: string; ownerType: "bot" | "group"; ownerId: string; threadId: string };
  tray?: ReactNode;
  render: (text: string) => ReactNode;
}) {
  return (
    <div
      data-reply-blocks
      className="relative flex w-full items-end gap-1.5 has-[[data-force-open]]:max-md:pb-9 has-[[data-force-open]]:touch:pb-9"
      data-citation-source={citation.messageId}
      data-citation-owner-type={citation.ownerType}
      data-citation-owner={citation.ownerId}
      data-citation-thread={citation.threadId}
    >
      <div data-reply-run className="flex min-w-0 max-w-[var(--chat-card-pct)] flex-col items-start gap-1">
        {blocks.map((block, index) => block.kind === "table"
          ? <div key={index} data-chat-bubble="table" data-reply-table-bubble className="w-fit min-w-0 max-w-full overflow-hidden rounded-4xl border border-hairline bg-card text-ink">{render(block.text)}</div>
          : <div key={index} data-chat-bubble="simple" data-reply-bubble data-reply-prose className={cn("w-fit min-w-0 max-w-[min(var(--chat-bubble-max),100%)]", SIMPLE_BOT_BUBBLE)}>{render(block.text)}</div>)}
      </div>
      {tray}
    </div>
  );
}
