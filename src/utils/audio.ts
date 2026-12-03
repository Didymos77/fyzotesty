let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Offline synthesized beep via Web Audio API (zero external audio files).
 */
export function playBeep(frequency = 880, durationMs = 180, volume = 0.25): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Ignore audio restrictions on locked/muted devices
  }
}

export function playTimerFinishChime(): void {
  playBeep(880, 220, 0.3);
  setTimeout(() => playBeep(1174, 220, 0.3), 260);
  setTimeout(() => playBeep(1396, 420, 0.35), 520);
}

/** Seconds remaining at which the 2-minute countdown plays a milestone beep. */
export const COUNTDOWN_MILESTONES_SEC = [60, 30, 15] as const;

export function isCountdownMilestone(secondsLeft: number): boolean {
  return (COUNTDOWN_MILESTONES_SEC as readonly number[]).includes(secondsLeft);
}

export function playCountdownMilestone(): void {
  playBeep(1000, 160, 0.3);
  setTimeout(() => playBeep(1000, 160, 0.3), 240);
}
