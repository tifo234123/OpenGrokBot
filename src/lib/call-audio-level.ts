import { useEffect, useState } from "react";

const TICK_MS = 80;
const GAIN = 8;
const DECAY = 0.6;

/** Root mean square of one frame of samples, 0 for an empty frame. */
export function rms(samples: ArrayLike<number>): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) sum += samples[index]! * samples[index]!;
  return Math.sqrt(sum / samples.length);
}

/** The meter's next value: it rises at once with the sound and falls back over a few ticks, so words do not flicker. */
export function nextLevel(previous: number, loudness: number): number {
  return Math.min(1, Math.max(loudness * GAIN, previous * DECAY));
}

type Tap = { stream: MediaStream; meter: { node: MediaStreamAudioSourceNode; analyser: AnalyserNode; frame: Float32Array<ArrayBuffer> } | null };

/** How loud the loudest of `sources` is, 0 to 1, measured from the audio itself. `sources` is read on every tick, so a
 * stream that arrives after the call starts is picked up. 0 where the page cannot measure audio. */
export function useAudioLevel(sources: () => ReadonlyArray<MediaStream | null>, active: boolean): number {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!active || typeof AudioContext === "undefined") return;
    let context: AudioContext | null = null;
    const taps: Array<Tap | null> = [];
    let shown = 0;
    const tap = (stream: MediaStream): Tap => {
      try {
        if (!stream.getAudioTracks().length) return { stream, meter: null };
        context ??= new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        const node = context.createMediaStreamSource(stream);
        node.connect(analyser);
        return { stream, meter: { node, analyser, frame: new Float32Array(analyser.fftSize) } };
      } catch {
        return { stream, meter: null };
      }
    };
    const timer = setInterval(() => {
      let loudest = 0;
      sources().forEach((stream, slot) => {
        if ((taps[slot]?.stream ?? null) !== stream) {
          taps[slot]?.meter?.node.disconnect();
          taps[slot] = stream ? tap(stream) : null;
        }
        const meter = taps[slot]?.meter;
        if (!meter) return;
        meter.analyser.getFloatTimeDomainData(meter.frame);
        loudest = Math.max(loudest, rms(meter.frame));
      });
      const next = nextLevel(shown, loudest);
      if (Math.abs(next - shown) > 0.01) setLevel((shown = next));
    }, TICK_MS);
    return () => {
      clearInterval(timer);
      for (const current of taps) current?.meter?.node.disconnect();
      void context?.close().catch(() => undefined);
      setLevel(0);
    };
  }, [active, sources]);
  return active ? level : 0;
}
