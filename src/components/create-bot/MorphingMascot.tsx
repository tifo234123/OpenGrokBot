import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { alignRing, lerpRing, ringPath, sampleRing, settle, type Point, type Ring } from "@/lib/mascot-morph";
import { reducedMotion } from "../MenuMotion";
import { Eye, glossTones, paint } from "../GlossAvatar";
import { GLOSS_BODIES, type GlossBody, type GlossBodyId, type GlossEye } from "../../../shared/gloss-bodies";

export const MORPH_MS = 230;
export const SETTLE_MS = 700;
const TILTS = [-18, 16, -15, 19];

export type MascotFace = "happy" | "own";

const rings = new Map<GlossBodyId, Ring>();
function ringOf(id: GlossBodyId): Ring {
  let ring = rings.get(id);
  if (!ring) rings.set(id, ring = sampleRing(GLOSS_BODIES[id].d));
  return ring;
}

function eyeCentre(eye: GlossEye): Point {
  if (eye.kind === "circle") return [eye.cx, eye.cy];
  if (eye.kind === "rect") return [eye.x + eye.width / 2, eye.y + eye.height / 2];
  const numbers = eye.d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  return [(numbers[0]! + numbers.at(-2)!) / 2, (numbers[1]! + numbers.at(-1)!) / 2];
}

/** Where two closed happy eyes sit on a body: on its own eyes, or either end of a single one. */
export function eyeCentres(body: GlossBody): [Point, Point] {
  const [first, second] = body.eyes;
  if (first && second) return [eyeCentre(first), eyeCentre(second)];
  const [x, y] = eyeCentre(first!);
  const half = first!.kind === "rect" ? first!.width / 4 : 18;
  return [[x - half, y], [x + half, y]];
}

const happyEye = ([x, y]: Point) => `M${x - 13} ${y + 5}Q${x} ${y - 10} ${x + 13} ${y + 5}`;

/** The create-bot preview: an idling glossy mascot whose outline morphs from one body to the next, then tilts and opens
 * its eyes; `cheer` changing closes them into a smile. */
export function MorphingMascot({ body: bodyId, bodyColor, size, cheer, label }: {
  body: GlossBodyId; bodyColor: string; size: number; cheer: number; label?: string;
}) {
  const body = GLOSS_BODIES[bodyId];
  const uid = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const shown = useRef<{ ring: Ring; eyes: [Point, Point] }>({ ring: ringOf(bodyId), eyes: eyeCentres(body) });
  const [initial] = useState(() => ({ d: ringPath(ringOf(bodyId)), eyes: eyeCentres(body).map(happyEye) }));
  const [face, setFace] = useState<MascotFace>("happy");
  const [tilt, setTilt] = useState(-12);
  const [blink, setBlink] = useState(false);
  const turns = useRef(0);
  const { light, deep, ink } = glossTones(body, bodyColor);
  const id = (part: string) => `morph-${part}-${uid}`;

  const draw = (ring: Ring, eyes: [Point, Point]) => {
    const d = ringPath(ring);
    svg.current?.querySelectorAll("[data-morph-outline]").forEach((path) => path.setAttribute("d", d));
    svg.current?.querySelectorAll("[data-morph-eye]").forEach((path, index) => path.setAttribute("d", happyEye(eyes[index]!)));
  };

  useLayoutEffect(() => {
    const from = shown.current;
    const target = ringOf(bodyId);
    const eyes = eyeCentres(GLOSS_BODIES[bodyId]);
    if (from.ring === target) return;
    const to = alignRing(from.ring, target);
    shown.current = { ring: to, eyes };
    if (reducedMotion()) { draw(to, eyes); setFace("own"); return; }
    setFace("happy");
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / MORPH_MS);
      const e = settle(t);
      const lerp = (a: Point, b: Point): Point => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      draw(lerpRing(from.ring, to, e), [lerp(from.eyes[0], eyes[0]), lerp(from.eyes[1], eyes[1])]);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const open = window.setTimeout(() => {
      setTilt(TILTS[turns.current++ % TILTS.length]!);
      setFace("own");
    }, SETTLE_MS);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(open); draw(to, eyes); };
  }, [bodyId]);

  const cheered = useRef(cheer);
  useEffect(() => {
    if (cheered.current === cheer) return;
    cheered.current = cheer;
    setFace("happy");
  }, [cheer]);

  useEffect(() => {
    if (reducedMotion()) return;
    let timer = 0;
    const next = () => {
      timer = window.setTimeout(() => {
        setBlink(true);
        timer = window.setTimeout(() => { setBlink(false); next(); }, 150);
      }, 2600 + Math.random() * 2400);
    };
    next();
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <span className="create-bot-mascot" data-face={face} data-blink={blink || undefined} style={{ ["--create-bot-tilt" as string]: `${tilt}deg` }}>
      <svg ref={svg} viewBox="0 0 200 200" width={size} height={size} role={label ? "img" : undefined} aria-label={label}
        aria-hidden={label ? undefined : true} data-morph-body={bodyId} style={{ overflow: "visible" }}>
        <defs>
          <radialGradient id={id("fill")} cx="0.32" cy="0.24" r="0.92" fx="0.3" fy="0.2">
            <stop offset="0" {...paint("stopColor", light)} />
            <stop offset="1" {...paint("stopColor", deep)} />
          </radialGradient>
          <linearGradient id={id("sheen")} x1="0" y1="0" x2="0" y2="0.52">
            <stop offset="0" stopColor="#fff" stopOpacity={0.35} />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={id("clip")}><path data-morph-outline d={initial.d} /></clipPath>
        </defs>
        <g className="create-bot-mascot-body">
          <path data-morph-outline d={initial.d} fill={`url(#${id("fill")})`} />
          <g clipPath={`url(#${id("clip")})`}>
            <rect width="200" height="200" fill={`url(#${id("sheen")})`} />
          </g>
          <g className="create-bot-eyes" data-eyes="happy" display={face === "happy" ? undefined : "none"}>
            {initial.eyes.map((d, index) => (
              <path key={index} data-morph-eye d={d} fill="none" {...paint("stroke", ink)} strokeWidth={7} strokeLinecap="round" />
            ))}
          </g>
          {face === "own" && (
            <g className="create-bot-eyes" data-eyes="own">
              {body.eyes.map((eye, index) => <Eye key={index} eye={eye} ink={ink} />)}
            </g>
          )}
        </g>
      </svg>
    </span>
  );
}
