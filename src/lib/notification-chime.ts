let context: AudioContext | null = null;

const NOTES: ReadonlyArray<readonly [hertz: number, startsAt: number]> = [[880, 0], [1174.66, 0.09]];

export function playNotificationChime(): void {
  if (typeof AudioContext === "undefined") return;
  try {
    context ??= new AudioContext();
    const now = context.currentTime;
    for (const [hertz, startsAt] of NOTES) {
      const tone = context.createOscillator(), level = context.createGain();
      tone.type = "sine";
      tone.frequency.value = hertz;
      level.gain.setValueAtTime(0.0001, now + startsAt);
      level.gain.exponentialRampToValueAtTime(0.12, now + startsAt + 0.01);
      level.gain.exponentialRampToValueAtTime(0.0001, now + startsAt + 0.22);
      tone.connect(level).connect(context.destination);
      tone.start(now + startsAt);
      tone.stop(now + startsAt + 0.24);
    }
  } catch {
    // Audio can be unavailable (no output device, or the page may not start it yet); the banner still shows.
  }
}
