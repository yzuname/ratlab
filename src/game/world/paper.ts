// Карточки эксперимента (Canvas 2D → текстура): пример на клетчатом бланке со скотчем,
// схема развилки или отсека, космические стрелки с ответами и табличка «ШЛЮЗ · ВЫХОД».

import * as THREE from 'three';

import { toScreen, type JunctionHint, type PlazaHint } from '../../core/hints.ts';
import { subCells } from '../../core/maze.ts';

export const PAPER_PX_W = 420;
export const PAPER_PX_H = 546;
const INK = '#1a2740';
const WALL_INK = '#a67442';
const FLOOR_INK = '#e4ebf0';
const FONT = "'Segoe UI', system-ui, Arial, sans-serif";

interface P { x: number; y: number }
const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: P, k: number): P => ({ x: a.x * k, y: a.y * k });

function blankCard(question: string): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = PAPER_PX_W;
  canvas.height = PAPER_PX_H;
  const ctx = canvas.getContext('2d')!;

  // Белый бланк лабораторной карточки в мелкую клетку
  ctx.fillStyle = '#f8f9f5';
  ctx.fillRect(0, 0, PAPER_PX_W, PAPER_PX_H);

  ctx.strokeStyle = 'rgba(92, 152, 186, 0.20)';
  ctx.lineWidth = 1;
  for (let x = 24; x < PAPER_PX_W; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, PAPER_PX_H);
    ctx.stroke();
  }
  for (let y = 24; y < PAPER_PX_H; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(PAPER_PX_W, y);
    ctx.stroke();
  }

  // Тёмная рамка карточки
  ctx.strokeStyle = '#334e68';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, PAPER_PX_W - 20, PAPER_PX_H - 20);

  // Полоса заголовка «ТЕСТ · НАВИГАЦИЯ»
  ctx.fillStyle = '#25425e';
  ctx.fillRect(10, 10, PAPER_PX_W - 20, 44);
  ctx.fillStyle = '#9be7f5';
  ctx.font = `700 20px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ТЕСТ · КУРС КОРАБЛЯ', PAPER_PX_W / 2, 33);

  // Полупрозрачная полоска малярного скотча сверху, держащая карточку
  ctx.save();
  ctx.translate(PAPER_PX_W / 2, 14);
  ctx.rotate(-0.03);
  ctx.fillStyle = 'rgba(235, 206, 134, 0.72)';
  ctx.fillRect(-74, -14, 148, 28);
  ctx.strokeStyle = 'rgba(150, 114, 54, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-74, -14, 148, 28);
  ctx.restore();

  text(ctx, question, PAPER_PX_W / 2, 112, 74);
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
  const headBase = add(tip, mul(dir, -30));
  ctx.strokeStyle = '#1b6d85';
  ctx.fillStyle = '#1b6d85';
  ctx.lineWidth = 12;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(headBase.x + dir.x * 2, headBase.y + dir.y * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(headBase.x + perp.x * 20, headBase.y + perp.y * 20);
  ctx.lineTo(headBase.x - perp.x * 20, headBase.y - perp.y * 20);
  ctx.closePath();
  ctx.fill();
}

function dot(ctx: CanvasRenderingContext2D, p: P, r: number): void {
  ctx.fillStyle = '#e85d4a';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function toTexture(ctx: CanvasRenderingContext2D, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(ctx.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Развилка: полоска картонной стенки (стена с карточкой — впереди), «вы здесь» и стрелки. */
export function junctionPaper(hint: JunctionHint, anisotropy: number): THREE.CanvasTexture {
  const ctx = blankCard(hint.task.question);
  const c = { x: PAPER_PX_W / 2, y: 348 };
  if (!hint.onPost) {
    ctx.fillStyle = WALL_INK;
    ctx.fillRect(PAPER_PX_W / 2 - 105, 206, 210, 24);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(PAPER_PX_W / 2 - 105, 206, 210, 24);
  }
  dot(ctx, c, 12);   // «вы здесь»
  for (const a of hint.arrows) {
    const dir = toScreen(hint.facing, a.direction);
    arrow(ctx, add(c, mul(dir, 26)), add(c, mul(dir, 114)));
    const label = add(c, mul(dir, dir.y > 0 ? 150 : 158));
    text(ctx, String(a.label), label.x, label.y, 58);
  }
  return toTexture(ctx, anisotropy);
}

/** Ангар/поляна: план отсека сверху (верх карточки — куда смотрит крыса) и стрелки из выходов. */
export function plazaPaper(hint: PlazaHint, anisotropy: number): THREE.CanvasTexture {
  const ctx = blankCard(hint.task.question);
  const local = (c: { col: number; row: number }) => toScreen(hint.facing, subCells(c, hint.here));
  const pts = hint.area.map(local);
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const cellSize = Math.min(28, 142 / Math.max(maxX - minX + 1, maxY - minY + 1));
  const center = { x: PAPER_PX_W / 2, y: 342 };
  const origin = add(center, mul({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, -cellSize));
  const px = (p: P) => add(origin, mul(p, cellSize));

  // Картонные стенки вокруг отсека и светлый пол
  const tl = px({ x: minX, y: minY });
  ctx.fillStyle = WALL_INK;
  ctx.fillRect(
    tl.x - cellSize / 2 - 8,
    tl.y - cellSize / 2 - 8,
    (maxX - minX + 1) * cellSize + 16,
    (maxY - minY + 1) * cellSize + 16,
  );
  ctx.fillStyle = FLOOR_INK;
  for (const p of pts) {
    const q = px(p);
    ctx.fillRect(q.x - cellSize / 2, q.y - cellSize / 2, cellSize + 1, cellSize + 1);
  }
  for (const e of hint.exits) {
    const dir = toScreen(hint.facing, e.direction);
    const from = px(local(e.from));
    const gap = add(from, mul(dir, cellSize / 2 + 4));
    ctx.fillStyle = FLOOR_INK;
    ctx.fillRect(gap.x - cellSize / 2, gap.y - cellSize / 2, cellSize + 1, cellSize + 1);
    arrow(ctx, add(from, mul(dir, cellSize * 0.5 + 2)), add(from, mul(dir, cellSize * 0.5 + 48)));
    const label = add(from, mul(dir, cellSize * 0.5 + 84));
    text(ctx, String(e.label), label.x, label.y, 52);
  }
  dot(ctx, px(local(hint.here)), 9);   // «вы здесь»
  return toTexture(ctx, anisotropy);
}

/** Мультяшная табличка «ШЛЮЗ · ВЫХОД» с жёлто-чёрной полосой над картонным проёмом выхода. */
export function exitSign(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 176;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Жёлто-чёрная рамка шлюза
  ctx.fillStyle = '#f5c73d';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1b2436';
  for (let x = -h; x < w + h; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 20, h);
    ctx.lineTo(x + 20 + h * 0.5, 0);
    ctx.lineTo(x + h * 0.5, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Тёмно-синее табло в центре
  ctx.fillStyle = '#1a2c47';
  ctx.fillRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = '#63e6ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Надпись и значок сыра
  ctx.fillStyle = '#fff5b8';
  ctx.font = `800 58px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ШЛЮЗ · ВЫХОД', w / 2, h / 2 + 2);

  return toTexture(ctx, anisotropy);
}
