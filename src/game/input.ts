// Клавиатура, мышь и сенсорный ввод. Клавиши — по event.code (физическое место клавиши), поэтому WASD
// работает и в русской раскладке. Обзор мышью — через Pointer Lock, на тач-экранах — стик и свайп.

import type { StickState } from '../core/controls.ts';
import { TouchControls } from './touch.ts';

export class Input {
  readonly touch: TouchControls;
  private readonly down = new Set<string>();
  private readonly controller = new AbortController();
  private dx = 0;
  private dy = 0;
  private readonly element: HTMLElement;
  private isTouchMode: boolean;

  constructor(element: HTMLElement, onTouchModeChange?: (touch: boolean) => void) {
    this.element = element;
    this.isTouchMode = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    this.touch = new TouchControls(element, this.isTouchMode, () => {
      if (this.isTouchMode) return;
      this.isTouchMode = true;
      this.unlock();
      onTouchModeChange?.(true);
    });

    const { signal } = this.controller;
    window.addEventListener('keydown', (e) => {
      this.down.add(e.code);
      // стрелки и пробел не должны прокручивать страницу
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    }, { signal });
    window.addEventListener('keyup', (e) => this.down.delete(e.code), { signal });
    window.addEventListener('blur', () => {
      this.down.clear();
      this.touch.reset();
    }, { signal });
    document.addEventListener('mousemove', (e) => {
      if (this.locked) {
        this.dx += e.movementX;
        this.dy += e.movementY;
      }
    }, { signal });
  }

  get touchMode(): boolean {
    return this.isTouchMode;
  }

  get stick(): StickState {
    return this.touch.stick;
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  /** Накопленное с прошлого кадра движение мыши (только когда указатель захвачен). */
  takeMouseDelta(): { x: number; y: number } {
    const d = { x: this.dx, y: this.dy };
    this.dx = this.dy = 0;
    return d;
  }

  /** Накопленное с прошлого кадра смещение свайпа обзора на сенсорном экране. */
  takeTouchLookDelta(): { x: number; y: number } {
    return this.touch.takeLookDelta();
  }

  /** Включает/выключает сенсорное управление (активно только во время игры вне трубы). */
  setTouchActive(active: boolean): void {
    this.touch.setActive(active);
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  lock(): void {
    if (this.isTouchMode || this.locked) return;
    // Браузер может отказать (например, сразу после выхода по Esc) — тогда просто играем без мыши.
    try {
      const result = this.element.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => {});
    } catch {
      /* без захвата мыши можно играть стрелками */
    }
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  clear(): void {
    this.down.clear();
    this.dx = this.dy = 0;
    this.touch.reset();
  }

  dispose(): void {
    this.unlock();
    this.clear();
    this.touch.dispose();
    this.controller.abort();
  }
}
