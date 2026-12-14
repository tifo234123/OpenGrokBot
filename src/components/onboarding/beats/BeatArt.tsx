import { useEffect, useState } from "react";
import { ArrowUp, MousePointer2, Plus } from "lucide-react";
import { MausAvatar } from "@/components/Avatar";
import { reducedMotion } from "@/components/MenuMotion";
import { MAUS_COLORS, type MausColor } from "@/lib/mascot";
import { t } from "@/lib/i18n";

/** The welcome's mini composer types its line at a steady pace, once. */
export const TYPE_MS = 35;
const TYPE_DELAY_MS = 400;

export function useTyped(text: string, stepMs = TYPE_MS, instant = false): string {
  const [count, setCount] = useState(() => (instant || reducedMotion() ? text.length : 0));
  useEffect(() => {
    if (instant || reducedMotion()) { setCount(text.length); return; }
    setCount(0);
    let timer = 0;
    const start = window.setTimeout(() => {
      timer = window.setInterval(() => setCount((n) => {
        if (n + 1 >= text.length) window.clearInterval(timer);
        return Math.min(text.length, n + 1);
      }), stepMs);
    }, TYPE_DELAY_MS);
    return () => { window.clearTimeout(start); window.clearInterval(timer); };
  }, [text, stepMs, instant]);
  return text.slice(0, count);
}

const mascot = (color: MausColor, size: number, state: "curious" | "playful" | "idle" = "idle") => (
  <MausAvatar color={color} bodyId="pebble" bodyColor={MAUS_COLORS[color]} size={size} state={state} animated />
);

/** Meet: the app's mascot over a composer that types what the app is for. A picture, not a field. */
export function MeetArt({ instant = false }: { instant?: boolean }) {
  const line = t("onboarding.beat.meet.typed");
  const typed = useTyped(line, TYPE_MS, instant);
  return (
    <div className="flex flex-col items-center gap-6">
      <MausAvatar color="chrome" size={72} state="curious" animated />
      <div aria-hidden="true" data-demo-typing={typed.length === line.length ? "done" : "typing"} className="flex h-11 w-[400px] max-w-full items-center gap-2 rounded-full border border-hairline bg-composer ps-1.5 pe-1.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.08] text-ink-secondary"><Plus size={16} /></span>
        <span className="min-w-0 flex-1 truncate text-start text-[15px] leading-[22px] text-ink">
          {typed}<span className="onboarding-caret ms-px inline-block h-[17px] w-[1.5px] translate-y-[3px] bg-ink" />
        </span>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-app"><ArrowUp size={16} strokeWidth={2.4} /></span>
      </div>
    </div>
  );
}

/** This computer: a window with the bot's pointer and the bot beside it, drawn in the skin's own surfaces. */
export function ComputerArt() {
  return (
    <div aria-hidden="true" className="onboarding-window relative h-[200px] w-[340px] max-w-full overflow-hidden rounded-xl border border-hairline bg-card">
      <div className="flex h-7 items-center gap-1.5 border-b border-hairline/60 px-3">
        {[0, 1, 2].map((dot) => <span key={dot} className="size-2 rounded-full bg-ink/[0.15]" />)}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <span className="h-2.5 w-2/3 rounded-full bg-ink/[0.1]" />
        <span className="h-2.5 w-1/2 rounded-full bg-ink/[0.07]" />
        <span className="mt-2 h-14 w-full rounded-lg bg-ink/[0.05]" />
      </div>
      <span className="onboarding-pointer absolute start-[58%] top-[46%] text-ink"><MousePointer2 size={22} fill="currentColor" /></span>
      <span className="absolute bottom-3 end-3">{mascot("blue", 44, "curious")}</span>
    </div>
  );
}

/** A team: three bots in their own colours, drifting around the title. */
export function TeamArt({ compact = false }: { compact?: boolean }) {
  const size = compact ? 40 : 64;
  return (
    <div className={compact ? "onboarding-team onboarding-team-compact" : "onboarding-team"} aria-hidden="true">
      <span className="onboarding-float onboarding-float-a">{mascot("red", size, "playful")}</span>
      <span className="onboarding-float onboarding-float-b">{mascot("teal", size, "curious")}</span>
      <span className="onboarding-float onboarding-float-c">{mascot("blue", size, "playful")}</span>
    </div>
  );
}
