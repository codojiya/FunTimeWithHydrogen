import { useAppStore } from '@/store/useAppStore';

export type SoundEvent =
  | 'activate'
  | 'nav'
  | 'paste'
  | 'link-accepted'
  | 'start'
  | 'complete'
  | 'copy'
  | 'download'
  | 'error'
  | 'delete';

let audioCtx: AudioContext | null = null;
let lastPlayedAt = 0;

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
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationMs: number,
  volume: number,
  type: OscillatorType = 'sine',
  delayMs = 0,
  endFreq?: number,
  gainScale = 0.12
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delayMs / 1000;
  const dur = durationMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
  }

  const peak = Math.max(0.001, volume * gainScale);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

export function playSound(event: SoundEvent): void {
  const { soundEnabled, soundVolume, reduceMotion } = useAppStore.getState();
  if (!soundEnabled || soundVolume <= 0 || reduceMotion) return;

  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (nowMs - lastPlayedAt < 35) return;
  lastPlayedAt = nowMs;

  const vol = Math.min(1, Math.max(0, soundVolume));

  try {
    switch (event) {
      case 'activate':
        playTone(510, 48, vol, 'sine', 0, 560, 0.09);
        break;
      case 'nav':
        playTone(420, 34, vol, 'sine', 0, 450, 0.05);
        break;
      case 'paste':
        playTone(480, 52, vol, 'sine', 0, 620, 0.09);
        break;
      case 'link-accepted':
        playTone(587.33, 60, vol, 'sine', 0, undefined, 0.1);
        playTone(783.99, 85, vol, 'sine', 45, undefined, 0.1);
        break;
      case 'start':
        playTone(440, 75, vol, 'triangle', 0, undefined, 0.1);
        playTone(554.37, 100, vol, 'triangle', 55, undefined, 0.1);
        break;
      case 'complete':
        playTone(523.25, 100, vol, 'sine', 0, undefined, 0.12);
        playTone(783.99, 150, vol, 'sine', 80, undefined, 0.12);
        break;
      case 'copy':
        playTone(698.46, 45, vol, 'sine', 0, 880, 0.08);
        break;
      case 'download':
        playTone(659.25, 75, vol, 'sine', 0, undefined, 0.1);
        playTone(880, 110, vol, 'sine', 60, undefined, 0.1);
        break;
      case 'error':
        playTone(293.66, 95, vol, 'triangle', 0, 233.08, 0.1);
        break;
      case 'delete':
        playTone(311.13, 70, vol, 'sine', 0, 220, 0.09);
        break;
    }
  } catch {
    // Ignore audio context errors
  }
}
