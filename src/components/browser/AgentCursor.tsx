// Adapted from pingdotgg/t3code@00cdceb1 apps/web/src/components/preview/AgentBrowserCursor.tsx (AgentCursorMark) and
// agentBrowserCursorLogic.ts, MIT License, Copyright (c) 2026 T3 Tools Inc. (full text in third_party/t3-code/LICENSE);
// modified: OpenMausBot's colours, the acting bot's mascot rides beside the pointer.
import { useEffect, useState } from "react";

import { MASCOT_BODY_INK, mascotBodyColorSchema } from "../../../shared/bot-avatar";
import { GLOSS_BODIES, isGlossBody } from "../../../shared/gloss-bodies";
import { BotAvatar, type BotAvatarProps } from "../Avatar";

const CURSOR_ACTIVE_MS = 700;
const TYPING_ACTIVE_MS = 1600;
const MASCOT_PX = 24;
const MASCOT_REACH_PX = 23;
const MASCOT_SWING_DEG = 58;
const REST_HEADING_DEG = -135;
const MIN_HEADING_PX = 4;

export type CursorController = "human" | "agent" | "none";
export type AgentCursorPhase = "move" | "click" | "type";
export type AgentCursorBot = BotAvatarProps["bot"];

export function agentCursorOpacity(active: boolean, controller: CursorController): number {
  if (active) return 1;
  return controller === "human" ? 0.18 : 0.35;
}

/** The heading closest to `from` that points along (dx, dy), so a turn never spins the long way round. */
export function nextHeading(from: number, dx: number, dy: number): number {
  if (Math.hypot(dx, dy) < MIN_HEADING_PX) return from;
  const target = (Math.atan2(dy, dx) * 180) / Math.PI;
  return from + ((((target - from) % 360) + 540) % 360) - 180;
}

/** Where the mascot's centre sits from the tip: behind the pointer, on whichever side is lower on screen. */
export function mascotOffset(heading: number): { x: number; y: number } {
  const options = [heading + 180 - MASCOT_SWING_DEG, heading + 180 + MASCOT_SWING_DEG].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    return { x: Math.cos(rad) * MASCOT_REACH_PX, y: Math.sin(rad) * MASCOT_REACH_PX };
  });
  return options[0]!.y >= options[1]!.y ? options[0]! : options[1]!;
}

/** The pointer wears the mascot's own colour: its custom body colour, a glossy body's fixed tone, else the bot's colour. */
export function agentCursorFill(bot: AgentCursorBot | undefined): string {
  if (!bot) return "var(--color-accent)";
  const custom = mascotBodyColorSchema.safeParse(bot.mascotBodyColor).data;
  if (custom) return custom === MASCOT_BODY_INK ? "var(--color-ink)" : custom;
  if (isGlossBody(bot.mascotBody) && bot.mascotBody !== "cursor") return GLOSS_BODIES[bot.mascotBody].deep;
  return `var(--identity-${bot.color})`;
}

/** The bot's pointer at a surface position: its tip is exactly where the bot acts, and its mascot rides behind it. */
export function AgentCursor({ phase, sequence, left, top, controller, bot }: {
  phase: AgentCursorPhase;
  sequence: number;
  left: number;
  top: number;
  controller: CursorController;
  bot?: AgentCursorBot;
}) {
  const [inactiveSequence, setInactiveSequence] = useState<number | null>(null);
  const active = inactiveSequence !== sequence;
  const [track, setTrack] = useState({ left, top, heading: REST_HEADING_DEG });
  if (track.left !== left || track.top !== top) {
    setTrack({ left, top, heading: nextHeading(track.heading, left - track.left, top - track.top) });
  }
  useEffect(() => {
    const timeout = window.setTimeout(() => setInactiveSequence(sequence), phase === "type" ? TYPING_ACTIVE_MS : CURSOR_ACTIVE_MS);
    return () => window.clearTimeout(timeout);
  }, [sequence, phase]);
  const typing = active && phase === "type";
  const pressed = phase === "click";
  const mascot = mascotOffset(track.heading);
  return (
    <div
      className="agent-cursor pointer-events-none absolute left-0 top-0 z-30"
      style={{ opacity: agentCursorOpacity(active, controller), transform: `translate3d(${left}px, ${top}px, 0)`, color: agentCursorFill(bot) }}
      aria-hidden="true"
      data-agent-cursor
      data-phase={active ? phase : "rest"}
    >
      {pressed ? <span key={`ring-${sequence}`} className="agent-cursor-ring" /> : null}
      {bot ? (
        <span className="agent-cursor-mascot" style={{ transform: `translate(${mascot.x - MASCOT_PX / 2}px, ${mascot.y - MASCOT_PX / 2}px)` }}>
          <span key={pressed ? `press-${sequence}` : "still"} className={pressed ? "agent-cursor-squash" : "block"}>
            <BotAvatar bot={bot} size={MASCOT_PX} state={typing ? "writing" : active ? "working" : "idle"} animated={active} />
          </span>
        </span>
      ) : null}
      <span className="agent-cursor-arrow" style={{ transform: `rotate(${track.heading}deg)` }}>
        <svg key={pressed ? `press-${sequence}` : "still"} className={pressed ? "agent-cursor-press" : undefined} width="24" height="24" viewBox="-21 -12 24 24" overflow="visible">
          <path d="M0 0 L-18 -9 L-13 0 L-18 9 Z" fill="currentColor" stroke="var(--color-card)" strokeWidth="1.75" strokeLinejoin="round" paintOrder="stroke" />
        </svg>
      </span>
    </div>
  );
}
