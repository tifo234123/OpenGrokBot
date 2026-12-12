import { useDeferredValue } from "react";
import { t } from "@/lib/i18n";
import { generalityHint } from "@/lib/prompt-generality";

/** A quiet note under an instructions editor when the text is long or full of specifics; it never stops a save. */
export function KeepGeneralHint({ text, className }: { text: string; className?: string }) {
  const reason = generalityHint(useDeferredValue(text));
  if (!reason) return null;
  return (
    <p data-keep-general={reason} role="note" className={className ?? "mt-1.5 text-[12px] leading-4 text-ink-tertiary"}>
      {t(reason === "long" ? "promptHint.long" : "promptHint.specific")}
    </p>
  );
}
