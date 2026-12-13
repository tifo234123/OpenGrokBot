export type Point = readonly [number, number];
export type Ring = readonly Point[];

export const RING_POINTS = 96;

const STEPS = 24;

function tokens(d: string): (string | number)[] {
  return [...d.matchAll(/[MLHVCQAZmlhvcqaz]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g)].map(([token]) => /[a-z]/i.test(token) ? token : Number(token));
}

function arcPoints(from: Point, rx: number, ry: number, rotation: number, large: boolean, sweep: boolean, to: Point): Point[] {
  const phi = (rotation * Math.PI) / 180;
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (from[0] - to[0]) / 2, dy = (from[1] - to[1]) / 2;
  const x1 = cos * dx + sin * dy, y1 = -sin * dx + cos * dy;
  let a = Math.abs(rx), b = Math.abs(ry);
  const scale = (x1 * x1) / (a * a) + (y1 * y1) / (b * b);
  if (scale > 1) { a *= Math.sqrt(scale); b *= Math.sqrt(scale); }
  const numerator = a * a * b * b - a * a * y1 * y1 - b * b * x1 * x1;
  const root = Math.sqrt(Math.max(0, numerator / (a * a * y1 * y1 + b * b * x1 * x1))) * (large === sweep ? -1 : 1);
  const cx1 = (root * a * y1) / b, cy1 = (-root * b * x1) / a;
  const cx = cos * cx1 - sin * cy1 + (from[0] + to[0]) / 2;
  const cy = sin * cx1 + cos * cy1 + (from[1] + to[1]) / 2;
  const angle = (ux: number, uy: number) => Math.atan2(uy, ux);
  const start = angle((x1 - cx1) / a, (y1 - cy1) / b);
  let delta = angle((-x1 - cx1) / a, (-y1 - cy1) / b) - start;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  const points: Point[] = [];
  for (let step = 1; step <= STEPS; step++) {
    const theta = start + (delta * step) / STEPS;
    const ex = a * Math.cos(theta), ey = b * Math.sin(theta);
    points.push([cos * ex - sin * ey + cx, sin * ex + cos * ey + cy]);
  }
  return points;
}

/** The outline of absolute path data (`M L H V C Q A Z`) as a dense polyline. */
export function flattenPath(d: string): Point[] {
  const list = tokens(d);
  const points: Point[] = [];
  let at: Point = [0, 0];
  let command = "";
  let index = 0;
  const next = () => list[index++] as number;
  while (index < list.length) {
    if (typeof list[index] === "string") command = (list[index++] as string).toUpperCase();
    if (command === "Z") continue;
    if (command === "M" || command === "L") { at = [next(), next()]; points.push(at); if (command === "M") command = "L"; }
    else if (command === "H") { at = [next(), at[1]]; points.push(at); }
    else if (command === "V") { at = [at[0], next()]; points.push(at); }
    else if (command === "C" || command === "Q") {
      const controls: Point[] = command === "C" ? [[next(), next()], [next(), next()]] : [[next(), next()]];
      const end: Point = [next(), next()];
      const from = at;
      for (let step = 1; step <= STEPS; step++) {
        const t = step / STEPS, u = 1 - t;
        if (controls.length === 2) {
          const [c1, c2] = controls as [Point, Point];
          points.push([u * u * u * from[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * end[0],
            u * u * u * from[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * end[1]]);
        } else {
          const [c] = controls as [Point];
          points.push([u * u * from[0] + 2 * u * t * c[0] + t * t * end[0], u * u * from[1] + 2 * u * t * c[1] + t * t * end[1]]);
        }
      }
      at = end;
    } else if (command === "A") {
      const rx = next(), ry = next(), rotation = next(), large = next() !== 0, sweep = next() !== 0;
      const end: Point = [next(), next()];
      points.push(...arcPoints(at, rx, ry, rotation, large, sweep, end));
      at = end;
    } else index++;
  }
  return points;
}

const signedArea = (ring: Ring) => ring.reduce((sum, [x, y], i) => {
  const [nx, ny] = ring[(i + 1) % ring.length]!;
  return sum + x * ny - nx * y;
}, 0);

/** `count` points spaced evenly along the closed outline, clockwise on screen, starting nearest straight up from its
 * centre so that two rings line up before they are aligned. */
export function sampleRing(d: string, count = RING_POINTS): Point[] {
  let line = flattenPath(d);
  if (signedArea(line) < 0) line = [...line].reverse();
  const lengths = [0];
  for (let i = 1; i <= line.length; i++) {
    const [ax, ay] = line[i - 1]!, [bx, by] = line[i % line.length]!;
    lengths.push(lengths[i - 1]! + Math.hypot(bx - ax, by - ay));
  }
  const total = lengths.at(-1)!;
  const ring: Point[] = [];
  let segment = 0;
  for (let k = 0; k < count; k++) {
    const target = (total * k) / count;
    while (lengths[segment + 1]! < target) segment++;
    const span = lengths[segment + 1]! - lengths[segment]! || 1;
    const t = (target - lengths[segment]!) / span;
    const [ax, ay] = line[segment]!, [bx, by] = line[(segment + 1) % line.length]!;
    ring.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
  }
  const cx = ring.reduce((sum, [x]) => sum + x, 0) / count;
  const top = ring.reduce((best, [x, y], i) => {
    const [bx, by] = ring[best]!;
    return Math.atan2(x - cx, -(y - 100)) ** 2 < Math.atan2(bx - cx, -(by - 100)) ** 2 && y < 100 ? i : best;
  }, 0);
  return [...ring.slice(top), ...ring.slice(0, top)];
}

/** `to` turned so that each of its points sits as close as it can to the point of `from` it will move from. */
export function alignRing(from: Ring, to: Ring): Ring {
  const n = to.length;
  let best = 0, bestCost = Infinity;
  for (let shift = 0; shift < n; shift++) {
    let cost = 0;
    for (let i = 0; i < n && cost < bestCost; i++) {
      const [ax, ay] = from[i]!, [bx, by] = to[(i + shift) % n]!;
      cost += (ax - bx) ** 2 + (ay - by) ** 2;
    }
    if (cost < bestCost) { bestCost = cost; best = shift; }
  }
  return [...to.slice(best), ...to.slice(0, best)];
}

export function lerpRing(from: Ring, to: Ring, t: number): Point[] {
  return from.map(([x, y], i) => [x + (to[i]![0] - x) * t, y + (to[i]![1] - y) * t]);
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

/** A smooth closed path through the ring's midpoints, each point a quadratic control. */
export function ringPath(ring: Ring): string {
  const n = ring.length;
  const mid = (i: number): Point => {
    const [ax, ay] = ring[i % n]!, [bx, by] = ring[(i + 1) % n]!;
    return [(ax + bx) / 2, (ay + by) / 2];
  };
  const [sx, sy] = mid(0);
  let d = `M${fmt(sx)} ${fmt(sy)}`;
  for (let i = 1; i <= n; i++) {
    const [cx, cy] = ring[i % n]!;
    const [mx, my] = mid(i);
    d += `Q${fmt(cx)} ${fmt(cy)} ${fmt(mx)} ${fmt(my)}`;
  }
  return `${d}Z`;
}

/** Overshoots a little past 1 and settles back, so the new outline squashes as it lands. */
export function settle(t: number): number {
  const c = 1.6;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}
