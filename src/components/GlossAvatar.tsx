import { forwardRef, memo, useImperativeHandle, useState } from "react";
import type { MausState } from "@/lib/mascot";
import { avatarMarks, type AvatarKind } from "@/lib/avatar-marks";
import { GLOSS_BODIES, type GlossBody, type GlossBodyId, type GlossEye } from "../../shared/gloss-bodies";
import { MASCOT_BODY_INK, mascotFaceInk, type MascotFaceColor } from "../../shared/bot-avatar";
import type { CursorAvatarHandle } from "./CursorAvatar";
import { ACTIVE_STATES } from "./mascot-motion";

function mix(hex: string, toward: string, t: number): string {
  const a = Number.parseInt(hex.slice(1), 16);
  const b = Number.parseInt(toward.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 0xff) + ((((b >> s) & 0xff) - ((a >> s) & 0xff)) * t));
  return `#${[ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const isDark = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * ((n >> 16) & 0xff) + 0.7152 * ((n >> 8) & 0xff) + 0.0722 * (n & 0xff) < 70;
};

/** The body's gradient ends and face ink, as CSS colours; a custom body colour replaces the palette, and a near-black
 * one gets a light face so the eyes stay visible. `key` names the tones for gradient ids. */
export function glossTones(body: GlossBody, bodyColor?: string | null, faceColor?: MascotFaceColor | null) {
  const face = mascotFaceInk(faceColor);
  if (bodyColor === MASCOT_BODY_INK) {
    return { light: "var(--color-ink)", deep: "color-mix(in srgb, var(--color-ink) 76%, var(--color-app))", ink: face ?? "var(--color-app)", key: "ink" };
  }
  const custom = bodyColor && /^#[0-9a-f]{6}$/i.test(bodyColor) ? bodyColor : null;
  const light = custom ? mix(custom, "#ffffff", isDark(custom) ? 0.22 : 0.45) : body.light;
  const deep = custom ?? body.deep;
  const ink = face ?? (custom ? (isDark(custom) && mascotFaceInk("white")) || "#111113" : body.ink);
  return { light, deep, ink, key: `${light.slice(1)}${deep.slice(1)}` };
}

/** SVG presentation attributes don't resolve `var()`, so a skin colour goes through `style`. */
export const paint = (property: "fill" | "stroke" | "stopColor", color: string) =>
  color.startsWith("#") ? { [property]: color } : { style: { [property]: color } };

const LIDS: Partial<Record<MausState, number>> = { sleeping: 0.12, "powering-down": 0.12, drowsy: 0.5, bored: 0.6 };

export type GlossAvatarProps = {
  body: GlossBodyId;
  size?: number;
  state?: MausState;
  animated?: boolean;
  faceColor?: MascotFaceColor | null;
  /** A custom `#rrggbb` body colour, or `MASCOT_BODY_INK`; it replaces the body's own palette. */
  bodyColor?: string | null;
  label?: string;
  kind?: AvatarKind;
};

export function Eye({ eye, ink }: { eye: GlossEye; ink: string }) {
  if (eye.kind === "circle") return <circle cx={eye.cx} cy={eye.cy} r={eye.r} {...paint("fill", ink)} />;
  if (eye.kind === "rect") return <rect x={eye.x} y={eye.y} width={eye.width} height={eye.height} rx={eye.rx} {...paint("fill", ink)} />;
  return <path d={eye.d} fill="none" {...paint("stroke", ink)} strokeWidth={eye.width} strokeLinecap="round" />;
}

function GlossAvatarComponent(
  { body: bodyId, size = 44, state = "idle", animated, faceColor, bodyColor, label, kind }: GlossAvatarProps,
  ref: React.Ref<CursorAvatarHandle>,
) {
  const body = GLOSS_BODIES[bodyId];
  const [blinks, setBlinks] = useState(0);
  useImperativeHandle(ref, () => ({ blink: () => setBlinks((n) => n + 1), spin: () => setBlinks((n) => n + 1), setExpression: () => {} }));

  const { light, deep, ink, key } = glossTones(body, bodyColor, faceColor);
  const busy = animated ?? ACTIVE_STATES.has(state);
  const lid = LIDS[state];
  // Named by what they draw, not by instance: identical avatars share identical defs, and a render is the same twice.
  const id = (part: string) => `gloss-${part}-${body.id}-${key}`;

  return (
    <span {...avatarMarks(kind, "mascot")} className="inline-flex shrink-0">
      <svg
        viewBox="0 0 200 200"
        width={`${size}px`}
        height={`${size}px`}
        role={label ? "img" : undefined}
        aria-label={label ?? undefined}
        aria-hidden={label ? undefined : true}
        data-gloss-body={body.id}
        style={{ overflow: "visible" }}
      >
        <defs>
          <radialGradient id={id("fill")} cx="0.32" cy="0.24" r="0.92" fx="0.3" fy="0.2">
            <stop offset="0" {...paint("stopColor", light)} />
            <stop offset="1" {...paint("stopColor", deep)} />
          </radialGradient>
          <linearGradient id={id("sheen")} x1="0" y1="0" x2="0" y2="0.52">
            <stop offset="0" stopColor="#fff" stopOpacity={body.sheen} />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={id("spot")}>
            <stop offset="0" stopColor="#fff" stopOpacity={Math.min(0.85, body.sheen + 0.3)} />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id("rim")} x1="0.15" y1="0.15" x2="0.85" y2="0.95">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.85" />
          </linearGradient>
          <clipPath id={id("clip")}><path d={body.d} /></clipPath>
        </defs>
        <g className="gloss-body" data-busy={busy || undefined}>
          <path d={body.d} fill={`url(#${id("fill")})`} />
          <g clipPath={`url(#${id("clip")})`}>
            <path d={body.d} fill={`url(#${id("sheen")})`} />
            <ellipse cx="66" cy="46" rx="32" ry="17" fill={`url(#${id("spot")})`} />
          </g>
          <path d={body.d} fill="none" stroke={`url(#${id("rim")})`} strokeWidth="3.5" />
          {body.edge && <path d={body.d} fill="none" stroke="#000" strokeOpacity="0.14" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
          <g
            key={blinks}
            className="gloss-eyes"
            data-live={busy || undefined}
            data-blink={blinks > 0 || undefined}
            style={lid === undefined ? undefined : { transform: `scaleY(${lid})` }}
          >
            {body.eyes.map((eye, i) => <Eye key={i} eye={eye} ink={ink} />)}
          </g>
        </g>
      </svg>
    </span>
  );
}

export const GlossAvatar = memo(forwardRef(GlossAvatarComponent));
