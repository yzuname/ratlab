// Лёгкий цокот крысиных лапок по лабораторной столешнице (Web Audio, без звуковых файлов).

import { seededRandom } from '../core/generator.ts';

const RATE = 22050;

function synthesizePawStep(ctx: AudioContext, seed: number): AudioBuffer {
  const rand = seededRandom(seed);
  const n = Math.floor(RATE * 0.095);
  const buf = new Float32Array(n);

  // Два быстрых микро-касания (подушечка лапки + лёгкий щелчок коготка)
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
      // Мягкий стук подушечки по пластику стола
      const pad = 0.55 * Math.sin(2 * Math.PI * padFreq * t) * Math.exp(-t / 0.0055);
      // Тонкий коготок
      const claw = 0.42 * Math.sin(2 * Math.PI * clawFreq * t) * Math.exp(-t / 0.0018);
      // Лёгкий шуршащий призвук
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

export class Footsteps {
  private readonly ctx: AudioContext;
  private readonly variants: AudioBuffer[];
  private last = 0;

  /** Создавать после действия пользователя (клик, клавиша) — иначе браузер не даст играть звук. */
  constructor() {
    this.ctx = new AudioContext();
    this.variants = [0, 1, 2, 3, 4].map((v) => synthesizePawStep(this.ctx, 2000 + v));
  }

  resume(): void {
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(loud: boolean): void {
    this.last = (this.last + 1 + Math.floor(Math.random() * (this.variants.length - 1))) % this.variants.length;
    const src = this.ctx.createBufferSource();
    src.buffer = this.variants[this.last];
    src.playbackRate.value = (loud ? 1.06 : 0.94) + (Math.random() - 0.5) * 0.22;
    const gain = this.ctx.createGain();
    gain.gain.value = loud ? 0.30 : 0.20;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
  }

  /** Короткий электронный пик при нажатии цифры на замке шлюза. */
  playKeyClick(): void {
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.055);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Мягкий сигнал ошибки при неверном ответе. */
  playWrong(): void {
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(230, now);
    osc.frequency.linearRampToValueAtTime(160, now + 0.22);
    gain.gain.setValueAtTime(0.10, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  /** Приятный сигнал разблокировки и мягкий шум раздвигающейся двери шлюза. */
  playDoorOpen(): void {
    this.resume();
    const now = this.ctx.currentTime;

    // Двухнотный сигнал «доступ открыт»
    for (const [offset, freq] of [[0, 523.25], [0.11, 783.99]] as const) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.14, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.26);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.28);
    }

    // Мягкий пневматический шум скольжения створок
    const dur = 0.85;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(180, now + dur);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now + 0.06);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now + 0.06);
    src.stop(now + dur + 0.02);
  }

  /** Звук скольжения и быстрого цокота лапок внутри пластиковой хомячьей трубы + мягкий «чпок» на выходе. */
  playTubeRide(durationSec: number): void {
    this.resume();
    const now = this.ctx.currentTime;
    const dur = Math.max(0.8, durationSec);

    // Полый пластиковый «свист» трубы
    const len = Math.floor(this.ctx.sampleRate * dur);
    const noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(760, now + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(300, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.14);
    gain.gain.setValueAtTime(0.11, now + dur - 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);

    // Весёлый дробный пластиковый перестук рёбер трубы во время пролёта
    const taps = Math.max(6, Math.floor(dur / 0.13));
    for (let i = 0; i < taps; i++) {
      const t = now + 0.08 + (i / taps) * (dur - 0.22);
      const osc = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      osc.type = 'triangle';
      const pitch = 290 + (i % 3) * 45 + Math.sin(i * 0.8) * 30;
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + 0.045);
      tg.gain.setValueAtTime(0.06, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(tg).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.055);
    }

    // Мягкий «поп!» при выкатывании из трубы
    const popAt = now + Math.max(0.1, dur - 0.12);
    const pop = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(340, popAt);
    pop.frequency.exponentialRampToValueAtTime(680, popAt + 0.09);
    popGain.gain.setValueAtTime(0.001, popAt);
    popGain.gain.linearRampToValueAtTime(0.14, popAt + 0.015);
    popGain.gain.exponentialRampToValueAtTime(0.001, popAt + 0.13);
    pop.connect(popGain).connect(this.ctx.destination);
    pop.start(popAt);
    pop.stop(popAt + 0.15);
  }

  dispose(): void {
    void this.ctx.close();
  }
}
