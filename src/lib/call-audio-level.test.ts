// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextLevel, rms, useAudioLevel } from "./call-audio-level";

describe("rms and nextLevel", () => {
  it("measures a frame and lets the meter fall back slowly", () => {
    expect(rms([])).toBe(0);
    expect(rms([0.5, -0.5, 0.5, -0.5])).toBe(0.5);
    expect(nextLevel(0, 0.05)).toBeCloseTo(0.4);
    expect(nextLevel(0.5, 0)).toBeCloseTo(0.3);
    expect(nextLevel(0, 1)).toBe(1);
  });
});

describe("useAudioLevel", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("follows the loudest stream, picks up one that arrives late, and skips one it cannot measure", () => {
    vi.useFakeTimers();
    const loudness = new Map<unknown, number>();
    const disconnect = vi.fn();
    class FakeContext {
      createAnalyser() {
        const analyser = { fftSize: 0, source: null as unknown, getFloatTimeDomainData: (frame: Float32Array) => frame.fill(loudness.get(analyser.source) ?? 0) };
        return analyser;
      }
      createMediaStreamSource(stream: { broken?: true }) {
        if (stream.broken) throw new Error("not a stream");
        return { connect: (analyser: { source: unknown }) => { analyser.source = stream; }, disconnect };
      }
      close() { return Promise.resolve(); }
    }
    vi.stubGlobal("AudioContext", FakeContext);
    const quiet = { getAudioTracks: () => [{}] } as unknown as MediaStream;
    const loud = { getAudioTracks: () => [{}] } as unknown as MediaStream;
    const broken = { broken: true, getAudioTracks: () => [{}] } as unknown as MediaStream;
    loudness.set(quiet, 0.01);
    loudness.set(loud, 0.1);
    let sources: Array<MediaStream | null> = [quiet, null, broken];
    const read = () => sources;
    let seen = -1;
    function Meter({ active }: { active: boolean }) {
      seen = useAudioLevel(read, active);
      return null;
    }
    const root = createRoot(document.createElement("div"));
    flushSync(() => root.render(createElement(Meter, { active: true })));
    flushSync(() => vi.advanceTimersByTime(100));
    expect(seen).toBeCloseTo(0.08);
    sources = [quiet, loud, broken];
    flushSync(() => vi.advanceTimersByTime(100));
    expect(seen).toBeCloseTo(0.8);
    flushSync(() => root.render(createElement(Meter, { active: false })));
    expect(seen).toBe(0);
    expect(disconnect).toHaveBeenCalledTimes(2);
    flushSync(() => root.unmount());
  });
});
