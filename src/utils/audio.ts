let audioCtx: AudioContext | null = null;

function getAudioContextCtor(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getAudioContext(): AudioContext | null {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  return audioCtx;
}

/**
 * Unlock / resume Web Audio on a user gesture (required for iPad Safari).
 * Call from Start / first tap handlers — never from timers or setState updaters.
 */
export async function unlockAudio(): Promise<void> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  } catch {
    // Ignore audio restrictions on locked/muted devices
  }
}

/**
 * Offline synthesized beep via Web Audio API (zero external audio files).
 * Safe to call from timers once unlockAudio() ran on a gesture.
 */
export function playBeep(frequency = 880, durationMs = 180, volume = 0.25): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      // Best-effort resume (works if already unlocked on this page).
      void ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const now = ctx.currentTime;
    // Short attack/release avoids clicks and helps Safari schedule reliably.
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  } catch {
    // Ignore audio restrictions on locked/muted devices
  }
}

export function playTimerFinishChime(): void {
  playBeep(880, 220, 0.3);
  setTimeout(() => playBeep(1174, 220, 0.3), 260);
  setTimeout(() => playBeep(1396, 420, 0.35), 520);
}

/** Seconds remaining at which the 2-minute countdown plays a double milestone beep. */
export const COUNTDOWN_MILESTONES_SEC = [60, 30, 15] as const;

/** Final seconds with a single tick beep each second (before finish chime at 0). */
export const COUNTDOWN_FINAL_TICKS_SEC = [5, 4, 3, 2, 1] as const;

export function isCountdownMilestone(secondsLeft: number): boolean {
  return (COUNTDOWN_MILESTONES_SEC as readonly number[]).includes(secondsLeft);
}

export function isCountdownFinalTick(secondsLeft: number): boolean {
  return (COUNTDOWN_FINAL_TICKS_SEC as readonly number[]).includes(secondsLeft);
}

export function playCountdownMilestone(): void {
  playBeep(1000, 160, 0.3);
  setTimeout(() => playBeep(1000, 160, 0.3), 240);
}

export function playCountdownFinalTick(): void {
  playBeep(700, 90, 0.22);
}

/** Short confirmation click when a bib / lap tap registers. */
export function playLapTapClick(): void {
  playBeep(980, 55, 0.18);
}

/** Distinctive double beep when a runner enters the final lap. */
export function playFinalLapCue(): void {
  playBeep(1320, 160, 0.3);
  setTimeout(() => playBeep(1320, 160, 0.3), 240);
}

/** Haptic pulse when available (often no-op on iOS Safari). */
export function vibrateTap(ms = 28): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported / blocked vibration
  }
}

/** Prefer both: haptic (when supported) + short beep so the referee feels the tap. */
export function feedbackLapTap(): void {
  vibrateTap();
  playLapTapClick();
}
