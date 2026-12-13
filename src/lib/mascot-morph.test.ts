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
});
