import { Mic } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { isMacPlatform } from "@/lib/keyboard-shortcuts";
import { SIMPLE_CONTROL } from "./composer-simple";

export function ComposerMicButton({ recording, size, quiet, onToggle }: {
  recording: boolean;
  size: "size-8" | "size-9";
  /** A bare glyph, as Advanced mode and the phone dock draw their controls, in place of Simple mode's tinted disc. */
  quiet: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle} data-composer-end="mic"
      aria-label={recording ? t("composer.dictation.stop") : t("composer.dictation.start")}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full",
        recording ? "animate-pulse bg-danger/20 text-danger" : quiet ? "text-ink-secondary hover:bg-raised hover:text-ink" : SIMPLE_CONTROL,
        size,
      )}
      title={recording ? t("composer.dictation.stopHint") : t("composer.dictation.hintKey", { keys: isMacPlatform() ? "⌘D" : "Ctrl+D" })}
    >
      <Mic size={16} className="[&_rect]:fill-current" />
    </button>
  );
}
