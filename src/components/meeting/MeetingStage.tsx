import { useEffect, useState, type CSSProperties } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { MAUS_COLORS, type MausColor, type MausState } from "@/lib/mascot";
import { profileInitials } from "@/lib/profile-name";
import { MEETING_PLATFORM_NAMES } from "../../../shared/meetings";
import type { MeetingStage as Stage } from "../../../shared/wire";
import { useStoreSelector } from "@/state/store-select";
import { BotAvatar, InitialsAvatar, type BotAvatarProps } from "../Avatar";

const PEOPLE_SHOWN = 5;
const isMausColor = (color: string): color is MausColor => Object.hasOwn(MAUS_COLORS, color);

const PHASE_LABEL = {
  starting: "meeting.stage.starting",
  joining: "meeting.stage.joining",
  lobby: "meeting.stage.lobby",
  in_meeting: "meeting.stage.live",
  ended: "meeting.stage.ended",
} as const satisfies Record<Stage["phase"], string>;

const MASCOT: Record<Stage["phase"], MausState> = {
  starting: "loading",
  joining: "thinking",
  lobby: "curious",
  in_meeting: "listening",
  ended: "idle",
};

/** Whole minutes in the meeting: from being let in until now, or until it left. */
export function meetingMinutes(stage: Pick<Stage, "joinedAt" | "endedAt">, now: number): number | null {
  if (stage.joinedAt === undefined) return null;
  return Math.max(0, Math.round(((stage.endedAt ?? now) - stage.joinedAt) / 60_000));
}

function useMinuteClock(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

function NameTag({ name }: { name: string }) {
  return (
    <span dir="auto" title={name} className="absolute bottom-1.5 start-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-md bg-app/80 px-1.5 text-[12px] leading-[18px] text-ink-secondary">
      {name}
    </span>
  );
}

/** A meeting the bot was asked to join, drawn as the call it is: the bot's own tile in its colour, with its mascot, and
 * a tile for each person it sees there. Above the meeting's card, which keeps the words and Leave. */
export function MeetingStage({ stage, bot }: { stage: Stage; bot: BotAvatarProps["bot"] }) {
  const now = useMinuteClock(stage.phase === "in_meeting");
  const platform = MEETING_PLATFORM_NAMES[stage.platform];
  const inside = stage.phase === "in_meeting" || (stage.phase === "ended" && stage.joinedAt !== undefined);
  const people = inside ? stage.people : [];
  const shown = people.slice(0, people.length > PEOPLE_SHOWN + 1 ? PEOPLE_SHOWN : PEOPLE_SHOWN + 1);
  const more = people.length - shown.length;
  const tiles = 1 + shown.length + (more > 0 ? 1 : 0);
  const minutes = meetingMinutes(stage, now);
  const lobby = stage.phase === "lobby";
  const dot = stage.phase === "in_meeting" ? "bg-success" : lobby ? "bg-warning" : "bg-ink-tertiary";
  return (
    <section
      aria-label={t("meeting.stage.label", { platform })}
      data-meeting-stage={stage.meetingId}
      data-meeting-phase={stage.phase}
      className="meeting-stage w-full rounded-2xl bg-composer p-2 ring-1 ring-composer-ring"
      style={{ "--call-tint": `var(--identity-${bot.color})` } as CSSProperties}
    >
      {stage.phase === "ended" ? (
        <div data-meeting-row className="flex items-center gap-1.5 px-1 pt-1">
          <BotAvatar bot={bot} state="idle" size={32} animated={false} />
          {shown.map((name, index) => (
            <span key={`${index}-${name}`} title={name}><InitialsAvatar initials={profileInitials({ name })} size={28} fontSize={11} className="bg-ink/[0.08]" /></span>
          ))}
          {more > 0 && <span className="text-[12px] text-ink-tertiary">{t("meeting.stage.more", { count: more })}</span>}
        </div>
      ) : (
        <div className={cn("grid gap-1.5", tiles === 1 ? "grid-cols-1" : tiles <= 4 ? "grid-cols-2" : "grid-cols-3")}>
          <div
            data-meeting-tile="bot"
            className={cn(
              "meeting-tile meeting-tile-bot relative flex items-center justify-center overflow-hidden rounded-xl",
              tiles === 1 ? "aspect-[16/7]" : "aspect-video",
              lobby && "meeting-lobby-ring",
            )}
          >
            <BotAvatar bot={bot} state={MASCOT[stage.phase]} size={tiles === 1 ? 64 : tiles <= 4 ? 52 : 40} trackPointer />
            {lobby && (
              <span className="absolute end-1.5 top-1.5 rounded-full bg-app/80 px-2 text-[12px] font-medium leading-[18px] text-ink">
                {t("meeting.stage.asking")}
              </span>
            )}
            <NameTag name={stage.shownAs} />
          </div>
          {shown.map((name, index) => (
            <div key={`${index}-${name}`} data-meeting-tile="person" className="meeting-tile relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-ink/[0.05]">
              <InitialsAvatar initials={profileInitials({ name })} size={tiles <= 4 ? 40 : 32} className="bg-ink/[0.08]" />
              <NameTag name={name} />
            </div>
          ))}
          {more > 0 && (
            <div data-meeting-tile="more" className="meeting-tile flex aspect-video items-center justify-center rounded-xl bg-ink/[0.05] text-[13px] font-medium text-ink-secondary">
              {t("meeting.stage.more", { count: more })}
            </div>
          )}
        </div>
      )}
      <div className="mt-2 flex items-center gap-2 px-1 text-[12px] leading-4">
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", dot)} />
        <span role="status" className="min-w-0 truncate font-medium text-ink">{t(PHASE_LABEL[stage.phase])}</span>
        <span className="min-w-0 truncate text-ink-tertiary">{platform}</span>
        <span className="ms-auto flex shrink-0 items-center gap-2 tabular-nums text-ink-tertiary">
          {stage.phase === "in_meeting" && <span>{t("meeting.stage.others", { count: stage.others })}</span>}
          {minutes !== null && <span>{t("meeting.stage.minutes", { minutes })}</span>}
        </span>
      </div>
      {lobby && <p className="mt-1 px-1 text-[12px] leading-4 text-ink-secondary">{t("meeting.stage.admit", { name: stage.shownAs, platform })}</p>}
    </section>
  );
}

/** The stage for a meeting card in a chat: drawn with the bot that posted it, as the store knows it. */
export function MeetingCardStage({ stage, botId, from }: { stage: Stage; botId: string; from?: { botId: string; name: string; color: string } }) {
  const id = from?.botId ?? botId;
  const bot = useStoreSelector((state) => state.bots.find((candidate) => candidate.id === id));
  const fallback = from && isMausColor(from.color) ? { name: from.name, color: from.color } : null;
  const shown = bot ?? fallback;
  return shown ? <MeetingStage stage={stage} bot={shown} /> : null;
}
