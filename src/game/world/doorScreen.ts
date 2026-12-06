// Фасад двери с кодовым замком: canvas-текстура створок и общее электронное табло
// (статус, пример, окошко ввода) для шлюза-выхода и дверец труб.

import type * as THREE from 'three';

import type { CodeLock } from '../../core/doors.ts';
import { FONT, canvasTexture, circle, newCanvas } from './canvas.ts';

/** Цвета и подписи табло в запертом состоянии; «открыто» и «ошибка» у всех дверей одинаковые. */
export interface LockScreenStyle {
  accent: string;
  led: string;
  text: string;
  lockedLabel: string;
  openLabel: string;
}

const OK = '#4be38a';
const BAD = '#ff645c';

/** Табло замка шириной во весь фасад, верхний край на высоте y. */
export function drawLockScreen(ctx: CanvasRenderingContext2D, door: CodeLock, y: number, style: LockScreenStyle): void {
  const W = ctx.canvas.width;
  const x = 44;
  const w = W - x * 2;
  const unlocked = door.state !== 'locked';
  const wrong = door.feedback === 'wrong';
  const pick = (ok: string, bad: string, idle: string) => (unlocked ? ok : wrong ? bad : idle);

  ctx.fillStyle = '#0e1c2c';
  ctx.fillRect(x, y, w, 260);
  ctx.strokeStyle = pick(OK, BAD, style.accent);
  ctx.lineWidth = 6;
  ctx.strokeRect(x, y, w, 260);

  // Строка статуса со светодиодом.
  ctx.fillStyle = pick('#133a2a', '#3e1a1e', '#182e44');
  ctx.fillRect(x + 3, y + 3, w - 6, 48);
  ctx.fillStyle = pick(OK, '#ff5952', style.led);
  circle(ctx, x + 30, y + 27, 9);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pick('#9bffc4', '#ffb0ab', style.text);
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(pick(style.openLabel, 'НЕВЕРНЫЙ КОД', style.lockedLabel), W / 2 + 8, y + 28);

  // Пример.
  ctx.fillStyle = unlocked ? '#b8ffd6' : '#fff7d0';
  ctx.font = `800 66px ${FONT}`;
  ctx.fillText(`${door.task.expr} = ${unlocked ? door.task.answer : '?'}`, W / 2, y + 120);

  // Окошко ввода ответа.
  const bx = x + 87;
  const by = y + 172;
  ctx.fillStyle = pick('#133827', '#3a161a', '#08121e');
  ctx.fillRect(bx, by, w - 174, 64);
  ctx.strokeStyle = pick(OK, BAD, style.accent);
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, w - 174, 64);
  ctx.fillStyle = pick('#6cffaa', '#ff9891', '#ffffff');
  ctx.font = `800 42px ${FONT}`;
  ctx.fillText(unlocked ? `✓ ${door.task.answer}` : door.input || '— —', W / 2, by + 34);
}

/** Текстура фасада двери и функция, перерисовывающая её, когда состояние замка изменилось. */
export function doorFacade(
  door: CodeLock,
  width: number,
  height: number,
  anisotropy: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): { texture: THREE.CanvasTexture; refresh: () => void } {
  const ctx = newCanvas(width, height);
  const texture = canvasTexture(ctx, anisotropy);
  let shown = '';
  const refresh = () => {
    const state = `${door.state}|${door.input}|${door.feedback}`;
    if (state === shown) return;
    shown = state;
    paint(ctx);
    texture.needsUpdate = true;
  };
  refresh();
  return { texture, refresh };
}
