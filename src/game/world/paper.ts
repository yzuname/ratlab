// Текстуры карточек эксперимента (Canvas 2D): пример на клетчатом бланке со скотчем,
// схема развилки или ангара со стрелками-ответами, а также табличка «ВЫХОД К СЫРУ».

import type * as THREE from 'three';

import { toScreen, type JunctionHint, type PlazaHint } from '../../core/hints.ts';
import { subCells, type Cell } from '../../core/maze.ts';
import { FONT, canvasTexture, circle, drawHazard, drawTape, newCanvas, polyline } from './canvas.ts';

const W = 420;
const H = 546;
const INK = '#1a2740';
const WALL_INK = '#a67442';
const FLOOR_INK = '#e4ebf0';

interface P { x: number; y: number }
const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: P, k: number): P => ({ x: a.x * k, y: a.y * k });

/** Бланк в клетку с заголовком, скотчем и примером. */
function blankCard(expr: string): CanvasRenderingContext2D {
  const ctx = newCanvas(W, H);
  ctx.fillStyle = '#f8f9f5';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(92, 152, 186, 0.20)';
  ctx.lineWidth = 1;
  for (let x = 24; x < W; x += 24) {
    polyline(ctx, [x, 0, x, H]);
    ctx.stroke();
  }
  for (let y = 24; y < H; y += 24) {
    polyline(ctx, [0, y, W, y]);
    ctx.stroke();
  }

  ctx.strokeStyle = '#334e68';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  ctx.fillStyle = '#25425e';
  ctx.fillRect(10, 10, W - 20, 44);
  ctx.fillStyle = '#9be7f5';
  ctx.font = `700 20px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ТЕСТ · КУРС КОРАБЛЯ', W / 2, 33);

  drawTape(ctx, W / 2, 14, 148, 28, -0.03, 'rgba(235, 206, 134, 0.72)');
  text(ctx, `${expr} = ?`, W / 2, 112, 74);
  return ctx;
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number): void {
  ctx.fillStyle = INK;
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function arrow(ctx: CanvasRenderingContext2D, from: P, tip: P): void {
  const len = Math.hypot(tip.x - from.x, tip.y - from.y);
  const dir = { x: (tip.x - from.x) / len, y: (tip.y - from.y) / len };
  const perp = { x: -dir.y, y: dir.x };
  const base = add(tip, mul(dir, -30));
  ctx.strokeStyle = '#1b6d85';
  ctx.fillStyle = '#1b6d85';
  ctx.lineWidth = 12;
  ctx.lineCap = 'butt';
  polyline(ctx, [from.x, from.y, base.x + dir.x * 2, base.y + dir.y * 2]);
  ctx.stroke();
  polyline(ctx, [tip.x, tip.y, base.x + perp.x * 20, base.y + perp.y * 20, base.x - perp.x * 20, base.y - perp.y * 20], true);
  ctx.fill();
}

/** Красная точка «вы здесь». */
function dot(ctx: CanvasRenderingContext2D, p: P, r: number): void {
  ctx.fillStyle = '#e85d4a';
  circle(ctx, p.x, p.y, r);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
}

/** Развилка: полоска стены с карточкой впереди, точка «вы здесь» и стрелки с ответами. */
export function junctionPaper(hint: JunctionHint, anisotropy: number): THREE.CanvasTexture {
  const ctx = blankCard(hint.task.expr);
  const c = { x: W / 2, y: 348 };
  if (!hint.onStand) {
    ctx.fillStyle = WALL_INK;
    ctx.fillRect(W / 2 - 105, 206, 210, 24);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(W / 2 - 105, 206, 210, 24);
  }
  dot(ctx, c, 12);
  for (const a of hint.arrows) {
    const dir = toScreen(hint.facing, a.direction);
    arrow(ctx, add(c, mul(dir, 26)), add(c, mul(dir, 114)));
    const label = add(c, mul(dir, dir.y > 0 ? 150 : 158));
    text(ctx, String(a.label), label.x, label.y, 58);
  }
  return canvasTexture(ctx, anisotropy);
}

/** Ангар: план сверху (верх карточки — куда смотрит крыса) и стрелки из проходов. */
export function plazaPaper(hint: PlazaHint, anisotropy: number): THREE.CanvasTexture {
  const ctx = blankCard(hint.task.expr);
  const local = (c: Cell) => toScreen(hint.facing, subCells(c, hint.here));
  const pts = hint.area.map(local);
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const size = Math.min(28, 142 / Math.max(maxX - minX + 1, maxY - minY + 1));
  const origin = add({ x: W / 2, y: 342 }, mul({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, -size));
  const px = (p: P) => add(origin, mul(p, size));
  const floorTile = (q: P) => ctx.fillRect(q.x - size / 2, q.y - size / 2, size + 1, size + 1);

  // Картонные стены вокруг ангара и светлый пол.
  const tl = px({ x: minX, y: minY });
  ctx.fillStyle = WALL_INK;
  ctx.fillRect(tl.x - size / 2 - 8, tl.y - size / 2 - 8, (maxX - minX + 1) * size + 16, (maxY - minY + 1) * size + 16);
  ctx.fillStyle = FLOOR_INK;
  for (const p of pts) floorTile(px(p));

  for (const a of hint.arrows) {
    const dir = toScreen(hint.facing, a.direction);
    const from = px(local(a.from));
    ctx.fillStyle = FLOOR_INK;
    floorTile(add(from, mul(dir, size / 2 + 4)));   // проём в стене
    arrow(ctx, add(from, mul(dir, size * 0.5 + 2)), add(from, mul(dir, size * 0.5 + 48)));
    const label = add(from, mul(dir, size * 0.5 + 84));
    text(ctx, String(a.label), label.x, label.y, 52);
  }
  dot(ctx, px(local(hint.here)), 9);
  return canvasTexture(ctx, anisotropy);
}

/** Табличка «ВЫХОД К СЫРУ» в жёлто-чёрной рамке. */
export function exitSign(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 176;
  const ctx = newCanvas(w, h);
  drawHazard(ctx, 0, 0, w, h);

  ctx.fillStyle = '#1a2c47';
  ctx.fillRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = '#63e6ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.fillStyle = '#fff5b8';
  ctx.font = `800 46px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ВЫХОД К СЫРУ', w / 2, h / 2 + 2, w - 88);
  return canvasTexture(ctx, anisotropy);
}
