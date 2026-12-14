import { describe, expect, it } from "vitest";
import { GLOSS_BODIES } from "../../shared/gloss-bodies";
import { LOOK_BODIES } from "./bot-look";
import { alignRing, flattenPath, lerpRing, ringPath, sampleRing, settle } from "./mascot-morph";

const box = (points: readonly (readonly [number, number])[]) => ({
  minX: Math.min(...points.map(([x]) => x)), maxX: Math.max(...points.map(([x]) => x)),
  minY: Math.min(...points.map(([, y]) => y)), maxY: Math.max(...points.map(([, y]) => y)),
});

describe("mascot morph", () => {
  it("flattens lines, curves and arcs onto the outline they draw", () => {
    const square = box(flattenPath("M10 10 H90 V90 L10 90 Z"));
    expect(square).toEqual({ minX: 10, maxX: 90, minY: 10, maxY: 90 });
    const circle = flattenPath("M150 100 A50 50 0 1 1 50 100 A50 50 0 1 1 150 100 Z");
    for (const [x, y] of circle) expect(Math.hypot(x - 100, y - 100)).toBeCloseTo(50, 5);
    const curve = box(flattenPath("M0 0 C0 100 100 100 100 0 Q50 -50 0 0 Z"));
    expect(curve.maxY).toBeCloseTo(75, 1);
    expect(curve.minY).toBeCloseTo(-25, 1);
  });

  it("samples every body into the same number of evenly spaced points inside its own box", () => {
    for (const id of LOOK_BODIES) {
      const ring = sampleRing(GLOSS_BODIES[id].d, 96);
      expect(ring).toHaveLength(96);
      const { minX, maxX, minY, maxY } = box(ring);
      expect(minX, id).toBeGreaterThanOrEqual(0);
      expect(maxX, id).toBeLessThanOrEqual(200);
      expect(minY, id).toBeGreaterThanOrEqual(0);
      expect(maxY, id).toBeLessThanOrEqual(200);
      const steps = ring.map(([x, y], i) => Math.hypot(ring[(i + 1) % 96]![0] - x, ring[(i + 1) % 96]![1] - y));
      expect(Math.max(...steps) / Math.min(...steps), id).toBeLessThan(1.6);
    }
  });

  it("runs both rings the same way round, so a morph never turns the outline inside out", () => {
    const area = (ring: readonly (readonly [number, number])[]) => ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * y, 0);
    expect(area(sampleRing("M10 10 H90 V90 H10 Z", 32))).toBeGreaterThan(0);
    expect(area(sampleRing("M10 10 V90 H90 V10 Z", 32))).toBeGreaterThan(0);
  });

  it("turns the target ring to start where the source ring does", () => {
    const from = [[0, 0], [10, 0], [10, 10], [0, 10]] as const;
    const to = [[10, 10], [0, 10], [0, 0], [10, 0]] as const;
    expect(alignRing(from, to)).toEqual([[0, 0], [10, 0], [10, 10], [0, 10]]);
  });

  it("moves every point from its start to its end, overshooting and settling on the way", () => {
    const from = [[0, 0], [10, 0]] as const, to = [[20, 0], [30, 0]] as const;
    expect(lerpRing(from, to, 0)).toEqual([[0, 0], [10, 0]]);
    expect(lerpRing(from, to, 1)).toEqual([[20, 0], [30, 0]]);
    expect(lerpRing(from, to, 0.5)).toEqual([[10, 0], [20, 0]]);
    expect(settle(0)).toBe(0);
    expect(settle(1)).toBe(1);
    expect(Math.max(...[0.6, 0.7, 0.8, 0.9].map(settle))).toBeGreaterThan(1.05);
  });

  it("draws a ring as one closed path of quadratic curves", () => {
    const d = ringPath([[0, 0], [10, 0], [10, 10], [0, 10]]);
    expect(d).toBe("M5 0Q10 0 10 5Q10 10 5 10Q0 10 0 5Q0 0 5 0Z");
  });
  it("puts each point of a square halfway to its point on a diamond at the middle of the morph", () => {
    const from = sampleRing("M100 20 H180 V180 H20 V20 Z", 8);
    const to = alignRing(from, sampleRing("M100 0 L200 100 L100 200 L0 100 Z", 8));
    const rounded = (ring: readonly (readonly [number, number])[]) => ring.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
    expect(rounded(from)).toEqual([[100, 20], [180, 20], [180, 100], [180, 180], [100, 180], [20, 180], [20, 100], [20, 20]]);
    expect(rounded(to)).toEqual([[100, 0], [150, 50], [200, 100], [150, 150], [100, 200], [50, 150], [0, 100], [50, 50]]);
    expect(rounded(lerpRing(from, to, 0.5))).toEqual([[100, 10], [165, 35], [190, 100], [165, 165], [100, 190], [35, 165], [10, 100], [35, 35]]);
    expect(rounded(lerpRing(from, to, 0.25))).toEqual([[100, 15], [172.5, 27.5], [185, 100], [172.5, 172.5], [100, 185], [27.5, 172.5], [15, 100], [27.5, 27.5]]);
  });

  it("never crosses its own outline between any two bodies, the overshoot included", () => {
    const turn = (a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]) =>
      Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    const crossings = (ring: readonly (readonly [number, number])[]) => {
      let count = 0;
      for (let i = 0; i < ring.length; i++) {
        for (let j = i + 2; j < ring.length; j++) {
          if (i === 0 && j === ring.length - 1) continue;
          const a = ring[i]!, b = ring[(i + 1) % ring.length]!, c = ring[j]!, d = ring[(j + 1) % ring.length]!;
          if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) count++;
        }
      }
      return count;
    };
    expect(crossings([[0, 0], [10, 10], [10, 0], [0, 10]])).toBe(1);
    for (const fromId of LOOK_BODIES) {
      for (const toId of LOOK_BODIES) {
        if (fromId === toId) continue;
        const from = sampleRing(GLOSS_BODIES[fromId].d);
        const to = alignRing(from, sampleRing(GLOSS_BODIES[toId].d));
        for (const t of [0.25, 0.5, 0.75, 1.09]) expect(crossings(lerpRing(from, to, t)), `${fromId} to ${toId} at ${t}`).toBe(0);
      }
    }
  });
});
