// Общие помощники для процедурных текстур на Canvas 2D.

import * as THREE from 'three';

export const FONT = "'Segoe UI', system-ui, Arial, sans-serif";

export function newCanvas(width: number, height = width): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

export function canvasTexture(ctx: CanvasRenderingContext2D, anisotropy: number, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(ctx.canvas);
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Контур круга (без заливки и обводки). */
export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/** Контур прямоугольника со скруглёнными углами. */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Контур ломаной по точкам x0, y0, x1, y1, …; closed — замкнуть в многоугольник. */
export function polyline(ctx: CanvasRenderingContext2D, points: readonly number[], closed = false): void {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  if (closed) ctx.closePath();
}

/** Полупрозрачная полоска скотча с центром в (x, y). */
export function drawTape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
  color = 'rgba(232, 206, 146, 0.58)',
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(130, 98, 52, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';   // блик
  ctx.fillRect(-w / 2 + 4, -h / 2 + 3, w - 8, h * 0.28);
  ctx.restore();
}

/** Предупреждающая полоса в косую полоску. */
export function drawHazard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base = '#f5c73d',
  dark = '#1b2436',
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = dark;
  for (let s = x - h; s < x + w + h; s += 36) {
    polyline(ctx, [s, y + h, s + 18, y + h, s + 18 + h * 0.6, y, s + h * 0.6, y], true);
    ctx.fill();
  }
  ctx.restore();
}
