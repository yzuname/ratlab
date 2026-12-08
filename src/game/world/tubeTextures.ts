// Цветовые темы и процедурные текстуры пластиковых труб для хомяков.

import type * as THREE from 'three';

import { canvasTexture, circle, newCanvas } from './canvas.ts';

export interface TubeTheme {
  main: string;    // пластик трубы и рама дверцы
  ring: string;    // соединительные кольца
  dark: string;
  light: string;
}

export const TUBE_THEMES: readonly TubeTheme[] = [
  { main: '#24c4c4', ring: '#ff8c2b', dark: '#0f4d52', light: '#a8f7f7' },
  { main: '#ff8c2b', ring: '#22c4b8', dark: '#6b3309', light: '#ffd7ad' },
  { main: '#58c94c', ring: '#ffc42e', dark: '#1c5417', light: '#c8f7c2' },
  { main: '#ff5c8a', ring: '#36c2ff', dark: '#66152e', light: '#ffc7d8' },
  { main: '#3ca4ff', ring: '#ff9b29', dark: '#123b66', light: '#bde2ff' },
];

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

/** Вид в открытое устье: гофрированная труба, уходящая вглубь и вверх. */
export function tubeMouthTexture(theme: TubeTheme, anisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const ctx = newCanvas(S);
  const c = S / 2;

  // Тёплый просвет в глубине.
  const bg = ctx.createRadialGradient(c + 22, c - 28, 12, c, c, S * 0.5);
  bg.addColorStop(0, '#fffdf5');
  bg.addColorStop(0.22, theme.light);
  bg.addColorStop(0.58, theme.main);
  bg.addColorStop(1, theme.dark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Рёбра в перспективе: тёмная канавка, блик гребня и вентиляционные отверстия по бокам.
  for (let i = 1; i <= 11; i++) {
    const t = i / 11;
    const r = S * (0.49 - t * 0.39);
    const x = c + t * 24;
    const y = c - t * 32;

    ctx.strokeStyle = 'rgba(10, 26, 36, 0.38)';
    ctx.lineWidth = Math.max(2, (1 - t * 0.65) * 10);
    circle(ctx, x, y, r);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = Math.max(1.5, (1 - t * 0.65) * 4);
    ctx.beginPath();
    ctx.arc(x, y, r - 4, -Math.PI * 0.82, -Math.PI * 0.12);
    ctx.stroke();

    if (i % 2 === 1 && i <= 9) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      for (const a of [0.35, Math.PI - 0.35, -0.45, -Math.PI + 0.45]) {
        ctx.save();
        ctx.translate(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8));
        ctx.rotate(a);
        ellipse(ctx, 0, 0, Math.max(2, 6 * (1 - t * 0.55)), Math.max(3, 12 * (1 - t * 0.55)));
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Соединительное кольцо внутри.
  ctx.strokeStyle = theme.ring;
  ctx.lineWidth = 10;
  circle(ctx, c + 12, c - 16, S * 0.27);
  ctx.stroke();

  return canvasTexture(ctx, anisotropy);
}

/** Повторяющаяся стенка трубы: рёбра жёсткости, глянец и прорези (solid = true — непрозрачное колено в стене). */
export function ribbedTubeTexture(theme: TubeTheme, anisotropy: number, solid = false): THREE.CanvasTexture {
  const S = 256;   // u — вдоль оси трубы, v — вокруг неё
  const ctx = newCanvas(S);

  ctx.globalAlpha = solid ? 1 : 0.72;
  ctx.fillStyle = theme.main;
  ctx.fillRect(0, 0, S, S);
  ctx.globalAlpha = 1;

  const ribs = 8;
  const step = S / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * step;
    const g = ctx.createLinearGradient(x, 0, x + step, 0);
    g.addColorStop(0, 'rgba(8, 22, 32, 0.34)');
    g.addColorStop(0.28, 'rgba(255, 255, 255, 0.28)');
    g.addColorStop(0.55, 'rgba(255, 255, 255, 0.04)');
    g.addColorStop(1, 'rgba(8, 22, 32, 0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, step, S);
  }

  const sheen = ctx.createLinearGradient(0, 0, 0, S);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
  sheen.addColorStop(0.16, 'rgba(255, 255, 255, 0.04)');
  sheen.addColorStop(0.5, 'rgba(0, 0, 0, 0.14)');
  sheen.addColorStop(0.84, 'rgba(255, 255, 255, 0.04)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0.26)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, S, S);

  // Прорези: снаружи — сквозные (видны лабиринт и лаборатория), внутри стены — глухие вмятины.
  ctx.fillStyle = solid ? 'rgba(10, 26, 36, 0.28)' : 'rgba(0, 0, 0, 0.78)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i < ribs; i += 2) {
    for (const y of [42, 128, 214]) {
      ellipse(ctx, (i + 0.5) * step, y, 6.5, 16);
      if (!solid) ctx.globalCompositeOperation = 'destination-out';
      ctx.fill();
      if (!solid) ctx.globalCompositeOperation = 'source-over';
      ctx.stroke();
    }
  }

  return canvasTexture(ctx, anisotropy, true);
}

/** Коврик-ориентир на столе под выходом трубы. */
export function landingMatTexture(theme: TubeTheme, anisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const ctx = newCanvas(S);
  const c = S / 2;

  const grad = ctx.createRadialGradient(c, c, 12, c, c, c - 8);
  grad.addColorStop(0, `${theme.main}55`);
  grad.addColorStop(0.7, `${theme.main}26`);
  grad.addColorStop(1, `${theme.main}00`);
  ctx.fillStyle = grad;
  circle(ctx, c, c, c - 8);
  ctx.fill();

  ctx.strokeStyle = theme.ring;
  ctx.lineWidth = 7;
  ctx.setLineDash([22, 14]);
  circle(ctx, c, c, c - 26);
  ctx.stroke();

  return canvasTexture(ctx, anisotropy);
}
