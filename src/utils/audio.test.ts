import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  __resetAudioForTests,
  COUNTDOWN_FINAL_TICKS_SEC,
  COUNTDOWN_MILESTONES_SEC,
  isCountdownFinalTick,
  isCountdownMilestone,
  unlockAndBeep,
  unlockAudio,
} from './audio';

describe('countdown milestones', () => {
  it('double-beeps at 1:00, 0:30 and 0:15 remaining', () => {
    expect([...COUNTDOWN_MILESTONES_SEC]).toEqual([60, 30, 15]);
    for (let s = 0; s <= 120; s++) {
      expect(isCountdownMilestone(s)).toBe(s === 60 || s === 30 || s === 15);
    }
  });

  it('ticks every second from 0:05 through 0:01 (no legacy 0:10 beep)', () => {
    expect([...COUNTDOWN_FINAL_TICKS_SEC]).toEqual([5, 4, 3, 2, 1]);
    for (let s = 0; s <= 120; s++) {
      expect(isCountdownFinalTick(s)).toBe(s >= 1 && s <= 5);
    }
    expect(isCountdownFinalTick(10)).toBe(false);
    expect(isCountdownMilestone(5)).toBe(false);
  });
});

describe('unlockAudio on iOS-like suspended context', () => {
  afterEach(() => {
    __resetAudioForTests();
    vi.unstubAllGlobals();
  });

  it('creates context, resumes, and primes before resolving', async () => {
    const start = vi.fn();
    const connect = vi.fn();
    const resume = vi.fn(async () => {
      state = 'running';
    });
    let state: AudioContextState = 'suspended';

    const fakeCtx = {
      get state() {
        return state;
      },
      sampleRate: 44100,
      currentTime: 0,
      resume,
      createBuffer: () => ({ getChannelData: () => new Float32Array(1) }),
      createBufferSource: () => ({ buffer: null, connect, start }),
      createOscillator: () => ({
        type: 'sine',
        frequency: { value: 0 },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }),
      createGain: () => ({
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      }),
      destination: {},
    };

    const AudioContextMock = vi.fn(function AudioContext(this: unknown) {
      return fakeCtx;
    });

    // audio.ts reads window.AudioContext (Node vitest has no real window Web Audio).
    vi.stubGlobal('window', {
      AudioContext: AudioContextMock,
      webkitAudioContext: undefined,
      setTimeout,
    });
    vi.stubGlobal('AudioContext', AudioContextMock);

    const ready = await unlockAudio();
    expect(AudioContextMock).toHaveBeenCalled();
    expect(resume).toHaveBeenCalled();
    expect(start).toHaveBeenCalled(); // silent buffer priming in the gesture path
    expect(ready).toBe(fakeCtx);
    expect(fakeCtx.state).toBe('running');
  });

  it('unlockAndBeep plays synchronously when context is already running (every lap tap)', async () => {
    const oscStart = vi.fn();
    const oscStop = vi.fn();
    let state: AudioContextState = 'suspended';
    const resume = vi.fn(async () => {
      state = 'running';
    });

    const fakeCtx = {
      get state() {
        return state;
      },
      sampleRate: 44100,
      currentTime: 1,
      resume,
      createBuffer: () => ({ getChannelData: () => new Float32Array(1) }),
      createBufferSource: () => ({
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
      }),
      createOscillator: () => ({
        type: 'sine',
        frequency: { value: 0 },
        connect: vi.fn(),
        start: oscStart,
        stop: oscStop,
      }),
      createGain: () => ({
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      }),
      destination: {},
    };

    const AudioContextMock = vi.fn(function AudioContext(this: unknown) {
      return fakeCtx;
    });

    vi.stubGlobal('window', {
      AudioContext: AudioContextMock,
      webkitAudioContext: undefined,
      setTimeout,
    });
    vi.stubGlobal('AudioContext', AudioContextMock);

    await unlockAudio();
    oscStart.mockClear();
    oscStop.mockClear();

    unlockAndBeep(980, 90, 0.34);
    // Already primed + running → tone must start on this call stack (not only after setTimeout).
    expect(oscStart).toHaveBeenCalled();
    expect(oscStop).toHaveBeenCalled();
  });
});
