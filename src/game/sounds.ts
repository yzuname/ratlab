// Звуки без звуковых файлов (Web Audio): цокот крысиных лапок, кодовый замок, дверь и пролёт по трубе.

import { seededRandom } from '../core/random.ts';

const RATE = 22050;

function synthesizePawStep(ctx: AudioContext, seed: number): AudioBuffer {
  const rand = seededRandom(seed);
  const n = Math.floor(RATE * 0.095);
  const buf = new Float32Array(n);

  // Два быстрых касания; в каждом — стук подушечки, щелчок коготка и шуршание.
  const taps = [
    { t0: 0, amp: 1.0 },
    { t0: Math.floor(RATE * (0.02 + rand() * 0.016)), amp: 0.58 + rand() * 0.2 },
  ];

  for (const tap of taps) {
    const padFreq = 340 + rand() * 160;
    const clawFreq = 2100 + rand() * 1200;
    const len = Math.floor(RATE * 0.022);
    for (let k = 0; k < len && tap.t0 + k < n; k++) {
      const t = k / RATE;
      const pad = 0.55 * Math.sin(2 * Math.PI * padFreq * t) * Math.exp(-t / 0.0055);
      const claw = 0.42 * Math.sin(2 * Math.PI * clawFreq * t) * Math.exp(-t / 0.0018);
      const brush = 0.25 * (rand() * 2 - 1) * Math.exp(-t / 0.004);
      buf[tap.t0 + k] += tap.amp * (pad + claw + brush);
    }
  }

  let y = 0;
  let peak = 1e-6;
  for (let i = 0; i < n; i++) {
    y += 0.62 * (buf[i] - y);
    buf[i] = y;
    peak = Math.max(peak, Math.abs(y));
  }

  const audio = ctx.createBuffer(1, n, RATE);
  const data = audio.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (buf[i] / peak) * 0.65;
  return audio;
}

export class Sounds {
  private readonly ctx: AudioContext;
  private readonly variants: AudioBuffer[];
  private last = 0;

  /** Создавать после действия пользователя (клик, клавиша) — иначе браузер не даст играть звук. */
  constructor() {
    this.ctx = new AudioContext();
    this.variants = [0, 1, 2, 3, 4].map((v) => synthesizePawStep(this.ctx, 2000 + v));
  }

  /** true, если AudioContext приостановлен (suspended или interrupted в iOS Safari). */
  get needsResume(): boolean {
    const state = this.ctx.state as string;
    return state !== 'running' && state !== 'closed';
  }

  resume(): void {
    if (this.needsResume) void this.ctx.resume().catch(() => {});
  }

  /** Шаг лапки; loud — на бегу. */
  playStep(loud: boolean): void {
    if (this.ctx.state !== 'running') {
      this.resume();
      return;
    }
    this.last = (this.last + 1 + Math.floor(Math.random() * (this.variants.length - 1))) % this.variants.length;
    const src = this.ctx.createBufferSource();
    src.buffer = this.variants[this.last];
    src.playbackRate.value = (loud ? 1.06 : 0.94) + (Math.random() - 0.5) * 0.22;
    const gain = this.ctx.createGain();
    gain.gain.value = loud ? 0.30 : 0.20;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
  }

  /** Короткий электронный пик при нажатии цифры на замке. */
  playKeyClick(): void {
    if (this.ctx.state === 'closed') return;
    this.tone(this.now(), 'triangle', 760, 620, 0.11, 0.06);
  }

  /** Сигнал ошибки при неверном ответе. */
  playWrong(): void {
    if (this.ctx.state === 'closed') return;
    this.tone(this.now(), 'sawtooth', 230, 160, 0.10, 0.24);
  }

  /** Двухнотный сигнал «доступ открыт» и пневматический шум раздвигающихся створок. */
  playDoorOpen(): void {
    if (this.ctx.state === 'closed') return;
    const now = this.now();
    this.tone(now, 'sine', 523.25, 523.25, 0.14, 0.26, 0.015);
    this.tone(now + 0.11, 'sine', 783.99, 783.99, 0.14, 0.26, 0.015);

    const end = now + 0.85;
    const hiss = this.noise(now + 0.06, end, 1.6);
    hiss.pitch.setValueAtTime(360, now + 0.08);
    hiss.pitch.exponentialRampToValueAtTime(180, end);
    hiss.volume.linearRampToValueAtTime(0.11, now + 0.18);
    hiss.volume.exponentialRampToValueAtTime(0.001, end);
  }

  /** Пролёт по трубе: полый свист, перестук рёбер и «поп» на выходе. */
  playTubeRide(durationSec: number): void {
    if (this.ctx.state === 'closed') return;
    const now = this.now();
    const dur = Math.max(0.8, durationSec);
    const end = now + dur;

    const whoosh = this.noise(now, end, 3.2);
    whoosh.pitch.setValueAtTime(340, now);
    whoosh.pitch.exponentialRampToValueAtTime(760, now + dur * 0.45);
    whoosh.pitch.exponentialRampToValueAtTime(300, end);
    whoosh.volume.linearRampToValueAtTime(0.12, now + 0.14);
    whoosh.volume.setValueAtTime(0.11, end - 0.22);
    whoosh.volume.exponentialRampToValueAtTime(0.001, end);

    const taps = Math.max(6, Math.floor(dur / 0.13));
    for (let i = 0; i < taps; i++) {
      const pitch = 290 + (i % 3) * 45 + Math.sin(i * 0.8) * 30;
      this.tone(now + 0.08 + (i / taps) * (dur - 0.22), 'triangle', pitch, pitch * 0.55, 0.06, 0.05);
    }
    this.tone(now + Math.max(0.1, dur - 0.12), 'sine', 340, 680, 0.14, 0.13, 0.015);
  }

  dispose(): void {
    void this.ctx.close();
  }

  private now(): number {
    this.resume();
    return this.ctx.currentTime;
  }

  /** Тон длиной length: высота скользит от from к to, громкость нарастает за attack и затухает. */
  private tone(at: number, type: OscillatorType, from: number, to: number, volume: number, length: number, attack = 0): void {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.9);
    gain.gain.setValueAtTime(attack > 0 ? 0.001 : volume, at);
    if (attack > 0) gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** Белый шум с at до end через полосовой фильтр; частоту фильтра и громкость задаёт вызывающий. */
  private noise(at: number, end: number, q: number): { pitch: AudioParam; volume: AudioParam } {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.floor(rate * (end - at)), rate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, at);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(at);
    return { pitch: filter.frequency, volume: gain.gain };
  }
}
