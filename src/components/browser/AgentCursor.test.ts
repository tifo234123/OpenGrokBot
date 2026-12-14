import { describe, expect, it } from "vitest";

import { agentCursorFill, mascotOffset, nextHeading } from "./AgentCursor";

describe("the bot's pointer heading", () => {
  it("turns toward where it moves, the short way round", () => {
    expect(nextHeading(-135, 100, 0)).toBe(0);
    expect(nextHeading(170, -100, -10)).toBeCloseTo(185.71, 2);
    expect(nextHeading(-170, -100, 10)).toBeCloseTo(-185.71, 2);
  });

  it("keeps its heading for a jitter of a few pixels", () => {
    expect(nextHeading(42, 2, -2)).toBe(42);
  });
});

describe("where the mascot rides", () => {
  it("sits behind the tip and below it", () => {
    const right = mascotOffset(0);
    expect(right.x).toBeLessThan(0);
    expect(right.y).toBeGreaterThan(0);
    const left = mascotOffset(180);
    expect(left.x).toBeGreaterThan(0);
    expect(left.y).toBeGreaterThan(0);
    expect(Math.hypot(right.x, right.y)).toBeCloseTo(23, 5);
  });
});

describe("the pointer's colour", () => {
  it("is the mascot's own colour, else the bot's identity colour, else the accent", () => {
    expect(agentCursorFill({ color: "blue", mascotBodyColor: "#12ab34", mascotBody: "bean" })).toBe("#12ab34");
    expect(agentCursorFill({ color: "orange", mascotBody: "bean" })).toBe("#1F72C2");
    expect(agentCursorFill({ color: "silver", mascotBodyColor: "ink", mascotBody: "bean" })).toBe("var(--color-ink)");
    expect(agentCursorFill({ color: "blue", mascotBodyColor: "not a colour" })).toBe("var(--identity-blue)");
    expect(agentCursorFill({ color: "blue", mascotBody: "cursor" })).toBe("var(--identity-blue)");
    expect(agentCursorFill(undefined)).toBe("var(--color-accent)");
  });
});
