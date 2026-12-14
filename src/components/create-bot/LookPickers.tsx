import type { KeyboardEvent, MouseEvent } from "react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { LOOK_BODIES, PALETTE_IDS, paletteLabel, paletteSwatch, type PaletteId } from "@/lib/bot-look";
import { bodyName } from "@/lib/mascot-names";
import type { GlossBodyId } from "../../../shared/gloss-bodies";
import { GlossAvatar } from "../GlossAvatar";

/** One tab stop per radio group: the arrows move the choice and the focus with it, wrapping, and Home and End go to
 * the ends. */
export function radioKeys<T extends string>(options: readonly T[], value: T | undefined, choose: (next: T) => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    const index = value === undefined ? -1 : options.indexOf(value), last = options.length - 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? last
      : event.key === "ArrowRight" || event.key === "ArrowDown" ? (index >= last ? 0 : index + 1)
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? (index <= 0 ? last : index - 1) : null;
    if (next === null) return;
    event.preventDefault();
    choose(options[next]!);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };
}

const tabStop = <T extends string>(options: readonly T[], value: T | undefined, option: T) => option === (value !== undefined && options.includes(value) ? value : options[0]) ? 0 : -1;

/** `keepFocus`: a press doesn't take focus from the field being typed in. */
const holdFocus = (keepFocus: boolean | undefined) => (event: MouseEvent) => { if (keepFocus) event.preventDefault(); };

export function ShapePicker({ value, onChange, bodyColor, labelledBy, keepFocus }: {
  value: GlossBodyId; onChange: (body: GlossBodyId) => void; bodyColor: string; labelledBy: string; keepFocus?: boolean;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="create-bot-shapes" onKeyDown={radioKeys(LOOK_BODIES, value, onChange)}>
      {LOOK_BODIES.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} aria-label={t("mascot.useBody", { name: bodyName(id) })}
          title={bodyName(id)} data-add-agent-body={id} tabIndex={tabStop(LOOK_BODIES, value, id)}
          onMouseDown={holdFocus(keepFocus)} onClick={() => onChange(id)}
          className={cn("create-bot-cell rounded-full", value === id && "create-bot-cell-on")}>
          <GlossAvatar body={id} bodyColor={bodyColor} size={36} animated={false} />
        </button>
      ))}
    </div>
  );
}

/** `value`: undefined rings no swatch, for a colour the palette doesn't have. */
export function PalettePicker({ value, onChange, labelledBy, keepFocus }: {
  value: PaletteId | undefined; onChange: (swatch: PaletteId) => void; labelledBy: string; keepFocus?: boolean;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="create-bot-colors" onKeyDown={radioKeys(PALETTE_IDS, value, onChange)}>
      {PALETTE_IDS.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} aria-label={t(paletteLabel(id))} title={t(paletteLabel(id))}
          data-add-agent-color={id} tabIndex={tabStop(PALETTE_IDS, value, id)}
          onMouseDown={holdFocus(keepFocus)} onClick={() => onChange(id)}
          className={cn("create-bot-cell rounded-full", value === id && "create-bot-cell-on")}>
          <span aria-hidden="true" className={cn("create-bot-swatch", id === "mono" && "bg-ink")}
            style={id === "mono" ? undefined : { background: paletteSwatch(id).tint }} />
        </button>
      ))}
    </div>
  );
}
