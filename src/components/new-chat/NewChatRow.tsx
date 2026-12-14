import { Plus, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { rowSelectedSurface } from "../SidebarRowMarkers";
import { SIMPLE_ROW_FOCUS } from "../SidebarSimpleTop";
import { endCompose } from "./compose-state";

/** The sidebar's stand-in for the message being started, at the top of the list while "To:" is open. */
export function NewChatRow() {
  return (
    <div data-new-chat-row="" className="group relative mb-1.5">
      <button type="button" aria-current="page" onClick={() => document.getElementById("to-picker-input")?.focus()}
        className={cn("flex w-full items-center gap-2.5 rounded-xl p-2 pe-9 text-start md:h-[54px] md:py-0", rowSelectedSurface, SIMPLE_ROW_FOCUS)}>
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.08] text-ink-secondary"><Plus size={18} /></span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium leading-5 text-ink">{t("newChat.title")}</span>
      </button>
      <button type="button" onClick={endCompose} aria-label={t("newChat.cancel")} title={t("newChat.cancel")}
        className="absolute end-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-ink-tertiary opacity-0 transition-opacity hover:bg-ink/[0.06] hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 touch:opacity-100 motion-reduce:transition-none">
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
