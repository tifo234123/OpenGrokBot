import { useEffect, useRef, useState, type CSSProperties } from "react";
import { botTravelMs, pointerTone, sayHoldMs, type PcPointer } from "@/lib/pc-screen";
import { BotAvatar, type BotAvatarProps } from "../Avatar";

export type PcLook = BotAvatarProps["bot"] & { name?: string };

export const POINTER_ARROW = "M1 1 L1 16.5 L4.8 12.9 L7.6 19 L10.2 17.8 L7.5 11.9 L12.6 11.9 Z";

/** Past these fractions of the picture the tag sits on the arrow's other side, so it stays on the picture; the
 * narrow one is for the card, where a bubble is half the picture's width. */
const FLIP_X = 0.72;
const FLIP_X_NARROW = 0.5;
const FLIP_Y = 0.82;

export const pointerPlace = (pointer: PcPointer, travelMs: number) =>
  ({ "--pc-x": pointer.x, "--pc-y": pointer.y, "--pc-travel": `${travelMs}ms` }) as CSSProperties;

export const pointerFlip = (pointer: PcPointer) => ({
  "data-flip-x": pointer.x > FLIP_X || undefined,
  "data-flip-x-narrow": pointer.x > FLIP_X_NARROW || undefined,
  "data-flip-y": pointer.y > FLIP_Y || undefined,
});

interface Said { text: string; speaking: boolean; open: boolean }

/** The bot's words for its newest step: open while spoken aloud and for `sayHoldMs` after, then closed. The text stays
 * while closed, so the bubble can shrink around it. */
function useSaid(pointer: PcPointer): Said | null {
  const [said, setSaid] = useState<Said | null>(null);
  const seen = useRef<PcPointer | null>(null);
  useEffect(() => {
    if (pointer === seen.current) return;
    seen.current = pointer;
    if (pointer.say) setSaid({ text: pointer.say, speaking: pointer.speaking === true, open: true });
    else if (pointer.speaking !== undefined) setSaid((now) => now && now.open && now.speaking !== pointer.speaking ? { ...now, speaking: pointer.speaking! } : now);
  }, [pointer]);
  useEffect(() => {
    if (!said?.open || said.speaking) return;
    const timer = setTimeout(() => setSaid((now) => (now === said ? { ...now, open: false } : now)), sayHoldMs(said.text));
    return () => clearTimeout(timer);
  }, [said]);
  return said;
}

/** The bot's pointer: an arrow in its colour and a tag with its mascot and name, which grows into a bubble with its words.
 * `compact` (a thumbnail) keeps the arrow and the mascot only. */
export function BotPointer({ look, pointer, compact = false }: { look: PcLook; pointer: PcPointer; compact?: boolean }) {
  const last = useRef<PcPointer | null>(null);
  const travel = useRef(0);
  if (last.current !== pointer) {
    travel.current = botTravelMs(last.current, pointer);
    last.current = pointer;
  }
  const said = useSaid(pointer);
  const shown = compact ? null : said;
  const { fill, ink } = pointerTone(look);
  const style = { ...pointerPlace(pointer, travel.current), "--pc-bot": fill, "--pc-bot-ink": ink } as CSSProperties;
  return (
    <span className="pc-pointer pc-pointer-bot" data-pc-pointer="bot" data-compact={compact || undefined} {...pointerFlip(pointer)} style={style}>
      {pointer.click && <span key={pointer.at} className="pc-ripple" data-pc-ripple="" style={{ animationDelay: `${travel.current}ms` }} />}
      <svg width="14" height="20" viewBox="0 0 14 20" className="pc-pointer-arrow-bot"><path d={POINTER_ARROW} /></svg>
      <span className="pc-tag" data-said={shown?.open ? "open" : undefined}>
        <span className="pc-tag-head">
          <span className="pc-tag-mascot">
            <BotAvatar bot={{ ...look, mascotBodyColor: ink }} size={compact ? 12 : 18} label="" animated />
          </span>
          {!compact && look.name && <span className="pc-tag-name">{look.name}</span>}
          {shown?.open && shown.speaking && <span className="pc-speaking" data-pc-speaking=""><i /><i /><i /><i /></span>}
        </span>
        {shown && (
          <span className="pc-say">
            <span dir="auto" className="pc-say-text">{shown.text}</span>
          </span>
        )}
      </span>
    </span>
  );
}
