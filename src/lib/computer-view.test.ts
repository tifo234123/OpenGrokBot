import { describe, expect, it } from "vitest";
import { containRect, moveTrackpadPointer, noteComputerActionPoint, readComputerActionPoint, trackpadGain } from "./computer-view";
import { actionDotScale } from "@/components/computer-view/ComputerActionDot";

describe("containRect", () => {
  it("letterboxes a 16:10 desktop inside a 16:9 stage", () => {
    expect(containRect({ width: 1600, height: 900 }, { width: 1280, height: 800 })).toEqual({ left: 80, top: 0, width: 1440, height: 900 });
  });

  it("letterboxes a wide desktop top and bottom", () => {
    expect(containRect({ width: 400, height: 400 }, { width: 800, height: 400 })).toEqual({ left: 0, top: 100, width: 400, height: 200 });
  });

  it("is empty before either side has a size", () => {
    expect(containRect({ width: 0, height: 900 }, { width: 1280, height: 800 })).toEqual({ left: 0, top: 0, width: 0, height: 0 });
  });
});

describe("the trackpad pointer", () => {
  it("moves slow strokes less than the finger and fast strokes further", () => {
    expect(trackpadGain(10, 100)).toBeCloseTo(0.95);
    expect(trackpadGain(400, 100)).toBe(3);
  });

  it("pins at the desktop's edges", () => {
    const view = { width: 1280, height: 800 };
    expect(moveTrackpadPointer({ x: 0.9, y: 0.1 }, { dxCssPx: 500, dyCssPx: -500, elapsedMs: 16 }, view)).toEqual({ x: 1, y: 0 });
  });

  it("moves relatively from where it was, by the share of the view the stroke covered", () => {
    const moved = moveTrackpadPointer({ x: 0.25, y: 0.5 }, { dxCssPx: 10, dyCssPx: 0, elapsedMs: 100 }, { width: 950, height: 600 });
    expect(moved.x).toBeCloseTo(0.26);
    expect(moved.y).toBe(0.5);
  });

  it("stays put while the view has no size", () => {
    expect(moveTrackpadPointer({ x: 0.25, y: 0.5 }, { dxCssPx: 10, dyCssPx: 10, elapsedMs: 100 }, { width: 0, height: 0 })).toEqual({ x: 0.25, y: 0.5 });
  });
});

describe("the bot's action point", () => {
  it("counts every action so the halo pulses again at the same spot, and clears", () => {
    noteComputerActionPoint("bot-a", { x: 0.5, y: 0.5 });
    noteComputerActionPoint("bot-a", { x: 0.5, y: 0.5 });
    expect(readComputerActionPoint("bot-a")).toEqual({ x: 0.5, y: 0.5, sequence: 2 });
    expect(readComputerActionPoint("bot-b")).toBeNull();
    noteComputerActionPoint("bot-a", null);
    expect(readComputerActionPoint("bot-a")).toBeNull();
  });
});

describe("the action dot", () => {
  it("keeps the measured size on a phone-wide view and grows with a wider one, up to twice", () => {
    expect(actionDotScale(300)).toBe(1);
    expect(actionDotScale(645)).toBe(1.5);
    expect(actionDotScale(2000)).toBe(2);
  });
});
