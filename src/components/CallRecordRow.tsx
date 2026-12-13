import { useMemo, useState } from "react";
import { AudioLines } from "lucide-react";

import { formatCallDuration } from "../../shared/live-call";
import { callRecordIsPartial, callRecordLines } from "@/lib/call-record";
import { intlLocale, t } from "@/lib/i18n";
import { localTurnsCall } from "@/lib/turns-call-log";
import type { Message } from "@/state/store";
import { CallLineItem, CallSheet } from "./CallSheet";

export function CallRecordRow({ message, transcript, botName, threadId, busy, hasMore }: {
  message: Message;
  transcript: readonly Message[];
  botName: string;
  threadId?: string;
  busy: boolean;
  hasMore: boolean;
}) {
  const [open, setOpen] = useState(false);
  const local = localTurnsCall(message.id);
  const call = message.call ?? local;
  const callId = message.call?.callId;
  const lines = useMemo(() => (callId === undefined ? [] : callRecordLines(transcript, callId)), [transcript, callId]);
  if (!call) return null;
  const title = message.call?.title?.trim() || t("chat.callRecord.voiceChat");
  const duration = formatCallDuration(call.seconds);
  const partial = !local && callRecordIsPartial(transcript, call, hasMore);
  // A labelled group, not a <section>: a named section is a landmark, and every call would add one.
  // The title line is the button a keyboard reaches, since a list cannot sit inside a button.
  return (
    <>
      <div
        role="group"
        data-testid="call-record"
        data-call-record={local ? "this-device" : "server"}
        aria-label={t("chat.callRecord.voiceLabel", { title, duration })}
        title={new Date(call.endedAt).toLocaleString(intlLocale())}
        onClick={() => setOpen(true)}
        className="group/call mx-auto flex w-fit max-w-[min(32rem,90%)] cursor-pointer flex-col items-center gap-1 px-4 py-1 text-[13px] text-ink-tertiary"
      >
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={t("chat.callRecord.open", { title })}
          className="flex max-w-full items-center gap-1.5 rounded-md transition-colors group-hover/call:text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <AudioLines size={14} aria-hidden="true" className="shrink-0" />
          <span className="min-w-0 truncate font-medium text-ink-secondary">{title}</span>
          <span className="shrink-0 tabular-nums">{`· ${duration}`}</span>
          {local && <span className="shrink-0">{`· ${t("chat.callRecord.thisDevice")}`}</span>}
        </button>
        {lines.length > 0 && (
          <ul className="flex max-w-full min-w-0 flex-col gap-0.5 text-[13px] text-ink-secondary">
            {lines.map((line) => <CallLineItem key={line.id} line={line} busy={busy} />)}
          </ul>
        )}
        {partial && <p className="max-w-full text-center text-[12px] text-ink-tertiary">{t("chat.callRecord.partial")}</p>}
      </div>
      {open && (
        <CallSheet
          record={call}
          local={Boolean(local)}
          transcript={transcript}
          botName={botName}
          threadId={threadId}
          busy={busy}
          partial={partial}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
