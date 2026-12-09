let audioCtx: AudioContext | null = null;
let unlockPromise: Promise<AudioContext | null> | null = null;
/** True after a successful gesture unlock with priming beep. */
let primedForPage = false;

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

/** Silent 1-sample buffer — must run inside the user-gesture call stack on iOS. */
function primeSilentBuffer(ctx: AudioContext): void {
  try {
    const sampleRate = ctx.sampleRate || 44100;
    const buffer = ctx.createBuffer(1, 1, sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
}

function scheduleTone(
  ctx: AudioContext,
  frequency: number,
  durationMs: number,
  volume: number,
): void {
  if (ctx.state !== 'running') return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  const now = ctx.currentTime;
  const dur = Math.max(0.03, durationMs / 1000);
  // linearRamp is more reliable than exponentialRamp on older WebKit.
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.01);
  gain.gain.linearRampToValueAtTime(0, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function playQuietPrimeBeep(ctx: AudioContext): void {
  // Audible but soft — satisfies iOS autoplay policy better than silence alone.
  scheduleTone(ctx, 720, 55, 0.12);
}

/**
 * Unlock / resume Web Audio on a user gesture (iPad Safari / PWA).
 * Call from Start, first lap tap, or first keypad press — never only from timers.
 * On first successful unlock plays a quiet priming beep.
 */
export function unlockAudio(): Promise<AudioContext | null> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return Promise.resolve(null);

    // Gesture-scoped silent buffer (required while still suspended on iOS).
    primeSilentBuffer(ctx);

    const finish = (ready: AudioContext): AudioContext => {
      if (ready.state === 'running' && !primedForPage) {
        primedForPage = true;
        playQuietPrimeBeep(ready);
      }
      return ready;
    };

    if (ctx.state === 'running') {
      finish(ctx);
      unlockPromise = Promise.resolve(ctx);
      return unlockPromise;
    }

    // Always (re)resume when suspended/interrupted — do not reuse a stale resolved promise.
    unlockPromise = ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          primeSilentBuffer(ctx);
          finish(ctx);
        }
        return ctx;
      })
      .catch(() => ctx);

    return unlockPromise;
  } catch {
    return Promise.resolve(null);
  }
}

/**
 * Offline synthesized beep (no audio files).
 * Never schedules into a suspended context — waits for unlock/resume first.
 */
export function playBeep(frequency = 880, durationMs = 180, volume = 0.3): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const run = (ready: AudioContext) => {
      try {
        scheduleTone(ready, frequency, durationMs, volume);
      } catch {
        // ignore
      }
    };

    if (ctx.state === 'running') {
      run(ctx);
      return;
    }

    void unlockAudio().then((ready) => {
      if (ready && ready.state === 'running') run(ready);
    });
  } catch {
    // ignore
  }
}

/**
 * Gesture helper: unlock + confirmation beep once context is running.
 * Use on Start / lap tap so iOS hears something in the same interaction.
 *
 * When AudioContext is already running (unlocked on Start), schedule the tone
 * synchronously inside the tap gesture — a deferred beep after setTimeout is
 * often silent on iPad Safari/PWA for mid-run bib taps.
 */
export function unlockAndBeep(frequency = 880, durationMs = 140, volume = 0.32): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'running' && primedForPage) {
      // Stay on the user-gesture stack (every 1 km lap / bib tap).
      primeSilentBuffer(ctx);
      scheduleTone(ctx, frequency, durationMs, volume);
      return;
    }
  } catch {
    // fall through to async unlock
  }

  void unlockAudio().then((ctx) => {
    if (!ctx || ctx.state !== 'running') return;
    // Short gap after the quiet priming beep so both are audible on first unlock.
    window.setTimeout(() => {
      try {
        scheduleTone(ctx, frequency, durationMs, volume);
      } catch {
        // ignore
      }
    }, 55);
  });
}

export function playTimerFinishChime(): void {
  playBeep(880, 220, 0.34);
  setTimeout(() => playBeep(1174, 220, 0.34), 260);
  setTimeout(() => playBeep(1396, 420, 0.4), 520);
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
  playBeep(1000, 180, 0.36);
  setTimeout(() => playBeep(1000, 180, 0.36), 240);
}

export function playCountdownFinalTick(): void {
  playBeep(760, 110, 0.3);
}

/** Short confirmation click when a bib / lap tap registers. */
export function playLapTapClick(): void {
  playBeep(980, 70, 0.28);
}

/** Distinctive double beep when a runner enters the final lap. */
export function playFinalLapCue(): void {
  playBeep(1320, 160, 0.34);
  setTimeout(() => playBeep(1320, 160, 0.34), 240);
}

/** Haptic pulse when available (often no-op on iOS Safari). */
export function vibrateTap(ms = 28): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore
  }
}

/**
 * Lap / bib tap feedback: unlock Web Audio on this gesture, vibrate if possible,
 * and always try a short confirmation beep (iOS often has no vibrate).
 * Call on every registered bib press (ordinary lap, final-lap entry, and finish).
 */
export function feedbackLapTap(): void {
  vibrateTap();
  unlockAndBeep(980, 90, 0.34);
}

/**
 * Feedback for a registered 1 km stopwatch bib tap.
 * Ordinary laps / finish: confirmation beep. Final-lap entry: confirmation + double cue.
 */
export function feedbackRunBibTap(kind: 'lap' | 'final_lap' | 'finish'): void {
  if (kind === 'final_lap') {
    vibrateTap();
    // Confirmation in-gesture first (same path as ordinary laps), then distinctive cue.
    unlockAndBeep(980, 90, 0.34);
    window.setTimeout(() => playFinalLapCue(), 120);
    return;
  }
  if (kind === 'finish') {
    vibrateTap();
    unlockAndBeep(1100, 100, 0.34);
    return;
  }
  feedbackLapTap();
}

/** Test-only: reset module unlock state between unit tests. */
export function __resetAudioForTests(): void {
  audioCtx = null;
  unlockPromise = null;
  primedForPage = false;
}
