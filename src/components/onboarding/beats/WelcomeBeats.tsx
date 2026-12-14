import { useEffect, useRef, useState, type ReactNode } from "react";
import { productName } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { onboardingPicks, saveOnboardingPicks, type Role } from "@/lib/onboarding-picks";
import { reducedMotion } from "@/components/MenuMotion";
import { ComputerArt, MeetArt, TeamArt } from "./BeatArt";
import { AppTiles, DataSharing, RoleTiles } from "./BeatPicks";

export type Beat = "meet" | "computer" | "team" | "role" | "apps" | "data";

/** The welcome's beats, in order; Data sharing only where usage data is the person's to choose. */
export function beatOrder(askUsageData: boolean): Beat[] {
  return ["meet", "computer", "team", "role", "apps", ...(askUsageData ? ["data" as const] : [])];
}

/** One beat gives way to the next by cross-fading over this long. */
export const BEAT_FADE_MS = 200;

/** Simple mode's first-run beats: what the app is, that it uses this computer, a team of bots, then what the person
 * works on and uses every day (which pick the bots the create-bot card suggests and the apps it recommends), and the
 * usage-data choice. `onDone` once the last beat's Next is pressed. */
export function WelcomeBeats({ usageData, onUsageData, onDone }: {
  usageData: boolean | null; onUsageData: (on: boolean) => void; onDone: () => void;
}) {
  const order = beatOrder(usageData !== null);
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState<{ beat: Beat; key: number } | null>(null);
  const [role, setRole] = useState<Role | null>(() => onboardingPicks().role);
  const [apps, setApps] = useState<string[]>(() => onboardingPicks().apps);
  const [turn, setTurn] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const beat = order[Math.min(index, order.length - 1)]!;
  const app = productName();

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(null), BEAT_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);
  useEffect(() => { next.current?.focus({ preventScroll: true }); }, [index]);

  const go = (step: 1 | -1) => {
    if (step === 1 && index === order.length - 1) {
      saveOnboardingPicks({ role, apps });
      onDone();
      return;
    }
    setTurn(turn + 1);
    if (!reducedMotion()) setLeaving({ beat, key: turn + 1 });
    setIndex((value) => Math.max(0, Math.min(order.length - 1, value + step)));
  };
  const blocked = beat === "role" && role === null;

  const content = (shown: Beat, live: boolean): ReactNode => {
    switch (shown) {
      case "meet": return <Body live={live} title={t("onboarding.beat.meet.title", { app })} art={<MeetArt instant={!live} />} />;
      case "computer": return <Body live={live} title={t("onboarding.beat.computer.title", { app })} art={<ComputerArt />} />;
      case "team": return <Body live={live} title={t("onboarding.beat.team.title")} art={<TeamArt />} />;
      case "role": return <Body live={live} title={t("onboarding.beat.role.title")} art={<TeamArt compact />}><RoleTiles value={role} onChange={setRole} /></Body>;
      case "apps": return <Body live={live} title={t("onboarding.beat.apps.title")}><AppTiles value={apps} onChange={setApps} /></Body>;
      case "data": return <Body live={live} title={t("onboarding.beat.data.title")} sub={t("onboarding.beat.data.sub", { app })}>
        <DataSharing on={usageData === true} onChange={onUsageData} app={app} />
      </Body>;
    }
  };

  return (
    <div data-welcome-beats={beat} className="flex min-h-full w-full items-center justify-center px-4 py-6">
      <div className="onboarding-stage relative flex h-[640px] max-h-full w-[900px] max-w-full flex-col items-center">
        <div className="relative w-[420px] max-w-full flex-1">
          {leaving && <div key={`out-${leaving.key}`} aria-hidden="true" inert className="onboarding-beat-out absolute inset-0">{content(leaving.beat, false)}</div>}
          <div key={`in-${turn}`} className={leaving ? "onboarding-beat-in absolute inset-0" : "absolute inset-0"}>{content(beat, true)}</div>
        </div>
        <div className="flex w-[420px] max-w-full flex-col gap-2 pt-4">
          <button ref={next} type="button" data-welcome-next="" data-primary="" disabled={blocked} onClick={() => go(1)}
            className="onboarding-next h-10 w-full rounded-full bg-ink text-[15px] font-medium text-app transition-opacity duration-[120ms] disabled:opacity-35 motion-reduce:transition-none">
            {t(beat === "data" ? "onboarding.beat.continue" : "onboarding.beat.next")}
          </button>
          {index > 0 ? <button type="button" data-welcome-back="" onClick={() => go(-1)}
            className="h-10 w-full rounded-full bg-ink/[0.08] text-[15px] font-medium text-ink transition-colors duration-[120ms] hover:bg-ink/[0.12] motion-reduce:transition-none">
            {t("onboarding.beat.back")}
          </button> : <span aria-hidden="true" className="h-10" />}
        </div>
      </div>
    </div>
  );
}

function Body({ live, title, sub, art, children }: { live: boolean; title: string; sub?: string; art?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center text-center">
      {art && <div className="mb-8 flex w-full justify-center">{art}</div>}
      <h1 id={live ? "welcome-title" : undefined} className="text-[20px] font-normal leading-7 tracking-[-0.01em] text-ink">{title}</h1>
      {sub && <p className="mt-1.5 text-[14px] leading-5 text-ink-secondary">{sub}</p>}
      {children && <div className="mt-6 w-full">{children}</div>}
    </div>
  );
}
