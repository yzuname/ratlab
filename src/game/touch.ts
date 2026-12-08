// Сенсорное управление для смартфонов и планшетов:
// левая половина экрана — плавающий виртуальный стик движения (отклонение >85% включает бег),
// правая половина экрана — обзор свайпом. Полноценный мультитач с раздельным pointerId.

import { ZERO_STICK, evaluateStick, type StickState } from '../core/controls.ts';
import { el } from '../ui/dom.ts';

const STICK_MAX_RADIUS = 46;

export class TouchControls {
  readonly root = el('div', { className: 'touch-controls hidden' });
  private readonly base: HTMLDivElement;
  private readonly knob = el('div', { className: 'touch-knob' });
  private readonly element: HTMLElement;
  private readonly controller = new AbortController();
  private readonly onTouchDetected: (() => void) | undefined;

  private touchMode: boolean;
  private active = false;

  private stickPointerId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickState: StickState = ZERO_STICK;

  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private lookDx = 0;
  private lookDy = 0;

  constructor(element: HTMLElement, initialTouchMode: boolean, onTouchDetected?: () => void) {
    this.element = element;
    this.touchMode = initialTouchMode;
    this.onTouchDetected = onTouchDetected;
    this.base = el('div', { className: 'touch-stick' }, this.knob);
    this.root.append(this.base);

    const { signal } = this.controller;
    // Ловим первое касание в любом месте окна (в том числе в главном меню на гибридных устройствах).
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.markTouch();
    }, { signal, capture: true, passive: true });

    element.addEventListener('pointerdown', (e) => this.onPointerDown(e), { signal });
    element.addEventListener('pointermove', (e) => this.onPointerMove(e), { signal });
    element.addEventListener('pointerup', (e) => this.releasePointer(e.pointerId), { signal });
    element.addEventListener('pointercancel', (e) => this.releasePointer(e.pointerId), { signal });
    element.addEventListener('lostpointercapture', (e) => this.releasePointer(e.pointerId), { signal });
    window.addEventListener('pointerup', (e) => this.releasePointer(e.pointerId), { signal });
    window.addEventListener('pointercancel', (e) => this.releasePointer(e.pointerId), { signal });
  }

  get stick(): StickState {
    return this.stickState;
  }

  /** Накопленное с прошлого кадра смещение свайпа обзора (в CSS-пикселях). */
  takeLookDelta(): { x: number; y: number } {
    const d = { x: this.lookDx, y: this.lookDy };
    this.lookDx = 0;
    this.lookDy = 0;
    return d;
  }

  /** Включает/выключает приём касаний и отображение стика (выключается на паузе, в меню и в трубе). */
  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (!active) this.reset();
    this.updateVisibility();
  }

  /** Сбрасывает активные касания, состояние стика и накопленный поворот. */
  reset(): void {
    this.releaseStick();
    this.lookPointerId = null;
    this.lookDx = 0;
    this.lookDy = 0;
  }

  dispose(): void {
    this.reset();
    this.controller.abort();
  }

  private markTouch(): void {
    if (this.touchMode) return;
    this.touchMode = true;
    this.updateVisibility();
    this.onTouchDetected?.();
  }

  private updateVisibility(): void {
    this.root.classList.toggle('hidden', !this.touchMode || !this.active);
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.pointerType !== 'touch') return;
    this.markTouch();
    if (!this.active) return;

    const rect = this.element.getBoundingClientRect();
    const isLeftHalf = e.clientX < rect.left + rect.width * 0.5;

    if (isLeftHalf && this.stickPointerId === null) {
      this.stickPointerId = e.pointerId;
      this.stickOriginX = e.clientX;
      this.stickOriginY = e.clientY;
      this.stickState = ZERO_STICK;
      this.capture(e.pointerId);

      this.base.style.left = `${(e.clientX - rect.left).toFixed(1)}px`;
      this.base.style.top = `${(e.clientY - rect.top).toFixed(1)}px`;
      this.base.classList.add('active');
      this.base.classList.remove('running');
      this.knob.style.transform = 'translate(0px, 0px)';
    } else if (!isLeftHalf && this.lookPointerId === null) {
      this.lookPointerId = e.pointerId;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      this.capture(e.pointerId);
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.active) return;
    if (e.pointerId === this.stickPointerId) {
      const ev = evaluateStick(e.clientX - this.stickOriginX, e.clientY - this.stickOriginY, STICK_MAX_RADIUS);
      this.stickState = { forward: ev.forward, side: ev.side, run: ev.run };
      this.knob.style.transform = `translate(${ev.knobX.toFixed(1)}px, ${ev.knobY.toFixed(1)}px)`;
      this.base.classList.toggle('running', ev.run);
    } else if (e.pointerId === this.lookPointerId) {
      this.lookDx += e.clientX - this.lookLastX;
      this.lookDy += e.clientY - this.lookLastY;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
    }
  }

  private releasePointer(pointerId: number): void {
    if (pointerId === this.stickPointerId) {
      this.releaseStick();
    } else if (pointerId === this.lookPointerId) {
      this.lookPointerId = null;
    }
  }

  private releaseStick(): void {
    this.stickPointerId = null;
    this.stickState = ZERO_STICK;
    this.base.classList.remove('active', 'running');
    this.base.style.left = '';
    this.base.style.top = '';
    this.knob.style.transform = '';
  }

  private capture(pointerId: number): void {
    try {
      this.element.setPointerCapture(pointerId);
    } catch {
      /* некоторые браузеры могут отклонить захват синтетического события */
    }
  }
}
