// Игровой HUD, полупрозрачные крысиные усы по краям экрана (с переключением) и окна паузы/победы.

import type { CodeLockDoor } from '../core/codeLock.ts';
import { el, formatTime } from './dom.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Создаёт симметричный SVG-силуэт крысиных усов: левые идут веером влево, правые — вправо. */
function buildWhiskersOverlay(): { root: HTMLDivElement; left: SVGSVGElement; right: SVGSVGElement } {
  const W = 320;
  const H = 180;
  // Кривые заданы для правой стороны (корень у мордочки слева x≈0, кончики тянутся вправо).
  const curves: readonly [number, number, number, number, number, number, number][] = [
    [2, 174, 118, 96, 278, 56, 2.3],
    [2, 178, 128, 122, 308, 102, 2.0],
    [2, 182, 120, 148, 286, 144, 1.75],
    [6, 186, 98, 168, 224, 172, 1.45],
  ];

  const makeSide = (side: 'left' | 'right'): SVGSVGElement => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', `whisker-side ${side}`);

    const defs = document.createElementNS(SVG_NS, 'defs');
    const grad = document.createElementNS(SVG_NS, 'linearGradient');
    const gradId = `whisker-grad-${side}`;
    grad.setAttribute('id', gradId);
    grad.setAttribute('gradientUnits', 'userSpaceOnUse');
    grad.setAttribute('x1', side === 'right' ? '0' : String(W));
    grad.setAttribute('y1', String(H));
    grad.setAttribute('x2', side === 'right' ? String(W) : '0');
    grad.setAttribute('y2', '70');

    const stop0 = document.createElementNS(SVG_NS, 'stop');
    stop0.setAttribute('offset', '0%');
    stop0.setAttribute('stop-color', '#f7f5ef');
    stop0.setAttribute('stop-opacity', '0.52');

    const stop1 = document.createElementNS(SVG_NS, 'stop');
    stop1.setAttribute('offset', '100%');
    stop1.setAttribute('stop-color', '#f7f5ef');
    stop1.setAttribute('stop-opacity', '0.14');

    grad.append(stop0, stop1);
    defs.append(grad);
    svg.append(defs);

    const mx = (x: number) => (side === 'right' ? x : W - x);
    for (const [x0, y0, cx, cy, x1, y1, width] of curves) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', `M ${mx(x0)} ${y0} Q ${mx(cx)} ${cy} ${mx(x1)} ${y1}`);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', `url(#${gradId})`);
      p.setAttribute('stroke-width', String(width));
      p.setAttribute('stroke-linecap', 'round');
      svg.append(p);
    }
    return svg;
  };
  const left = makeSide('left');
  const right = makeSide('right');
  const root = el('div', { className: 'whiskers' });
  root.append(left, right);
  return { root, left, right };
}

export class Hud {
  readonly root = el('div', { className: 'hud hidden' });
  private readonly whiskers = buildWhiskersOverlay();
  private readonly timer = el('div', { className: 'timer', text: '00:00' });
  private readonly name = el('div', { className: 'name' });
  private readonly hint = el('div', {
    className: 'hint',
    text: 'WASD + мышь или стрелки (← → — поворот) · Shift — бег · V — усы · Esc — пауза',
  });
  private readonly lockHint = el('div', { className: 'lock-hint', text: 'Щёлкните по окну, чтобы осматриваться мышью' });
  private readonly doorBox = el('div', { className: 'door-lock hidden' });
  private readonly doorTitle = el('div', { className: 'door-title' });
  private readonly doorExpr = el('span', { className: 'door-expr' });
  private readonly doorDigits = el('span', { className: 'door-digits' });
  private readonly doorCaret = el('span', { className: 'door-caret' });
  private readonly doorStatus = el('div', { className: 'door-status' });
  private whiskersOn = true;
  private doorVisible = false;
  private lastDoorSig = '';

  constructor() {
    const inputField = el('span', { className: 'door-input' }, this.doorDigits, this.doorCaret);
    const row = el('div', { className: 'door-row' }, this.doorExpr, inputField);
    this.doorBox.append(this.doorTitle, row, this.doorStatus);
    this.root.append(this.whiskers.root, this.timer, this.name, this.doorBox, this.lockHint, this.hint);
  }

  get whiskersEnabled(): boolean { return this.whiskersOn; }

  toggleWhiskers(): void {
    this.whiskersOn = !this.whiskersOn;
    this.whiskers.root.classList.toggle('hidden', !this.whiskersOn);
  }

  show(mazeName: string): void {
    this.name.textContent = mazeName;
    this.hint.classList.remove('faded');
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.updateDoor(undefined);
  }

  /** На время паузы и победы подсказки внизу не нужны — они просвечивают из-под окна. */
  hideHints(): void {
    this.hint.classList.add('faded');
    this.lockHint.classList.add('faded');
    this.updateDoor(undefined);
  }

  /** Обновить панель ввода кода для запертой двери (выхода или трубы). */
  updateDoor(door: CodeLockDoor | undefined): void {
    if (!door) {
      if (this.doorVisible) {
        this.doorVisible = false;
        this.lastDoorSig = '';
        this.doorBox.classList.add('hidden');
        this.doorBox.classList.remove('wrong', 'correct', 'portal');
      }
      return;
    }

    const sig = `${door.kind}|${door.skipSteps ?? 0}|${door.task.question}|${door.state}|${door.input}|${door.feedback}`;
    if (this.doorVisible && sig === this.lastDoorSig) return;
    this.doorVisible = true;
    this.lastDoorSig = sig;

    const isPortal = door.kind === 'portal';
    const unlocked = door.state !== 'locked';
    const wrong = door.feedback === 'wrong';
    const expr = door.task.question.replace(/\s*=\s*\?$/, '');

    this.doorTitle.textContent = isPortal
      ? unlocked
        ? 'ТРУБА ОТКРЫТА!'
        : `ТРУБА · СРЕЗКА (−${door.skipSteps ?? 0} ШАГОВ)`
      : unlocked
        ? 'ШЛЮЗ ОТКРЫТ!'
        : 'ШЛЮЗ ЗАПЕРТ · ВВЕДИТЕ ОТВЕТ';
    this.doorExpr.textContent = `${expr} =`;
    this.doorDigits.textContent = unlocked ? `✓ ${door.task.answer}` : door.input;
    this.doorCaret.classList.toggle('hidden', unlocked);
    this.doorStatus.textContent = unlocked
      ? isPortal
        ? 'Верно! Забегай внутрь трубы!'
        : 'Верно! Дверь открывается — вперёд за сыром!'
      : wrong
        ? 'Неверно — попробуйте ещё раз'
        : 'Введите ответ цифрами · Backspace — стереть · Enter — проверить';

    this.doorBox.classList.remove('hidden', 'wrong', 'correct', 'portal');
    if (isPortal) this.doorBox.classList.add('portal');
    if (unlocked) this.doorBox.classList.add('correct');
    else if (wrong) {
      // Перезапуск анимации встряски при повторной ошибке
      void this.doorBox.offsetWidth;
      this.doorBox.classList.add('wrong');
    }
  }

  update(elapsed: number, mouseLocked: boolean, timeSec: number, scurryPhase: number, scurryAmount: number): void {
    this.timer.textContent = formatTime(elapsed);
    this.hint.classList.toggle('faded', elapsed > 9 || this.doorVisible);   // подсказка плавно исчезает
    this.lockHint.classList.toggle('faded', mouseLocked || this.doorVisible);

    if (this.whiskersOn) {
      // Лёгкое живое подёргивание усов от корня у мордочки (дыхание + ритм бега крысы)
      const idle = Math.sin(timeSec * 3.2) * 0.9 + Math.sin(timeSec * 7.8) * 0.35;
      const runSway = Math.sin(scurryPhase) * 2.8 * scurryAmount;
      const runBob = Math.abs(Math.sin(scurryPhase)) * 5.0 * scurryAmount;
      this.whiskers.left.style.transform = `translateY(${runBob.toFixed(1)}px) rotate(${(idle + runSway).toFixed(2)}deg)`;
      this.whiskers.right.style.transform = `translateY(${runBob.toFixed(1)}px) rotate(${(-idle + runSway).toFixed(2)}deg)`;
    }
  }
}

/** Затемнение + панель с заголовком, строками и кнопками. */
export class Overlay {
  readonly root = el('div', { className: 'overlay hidden' });

  show(title: string, lines: string[], buttons: [string, () => void][]): void {
    const buttonEls = buttons.map(([text, onClick]) => el('button', { text, onClick }));
    this.root.replaceChildren(el('div', { className: 'panel' },
      el('h2', { text: title }),
      ...lines.map((line) => el('p', { text: line })),
      el('div', { className: 'buttons' }, ...buttonEls)));
    this.root.classList.remove('hidden');
    buttonEls[0]?.focus();
  }

  hide(): void { this.root.classList.add('hidden'); }
  get visible(): boolean { return !this.root.classList.contains('hidden'); }
}
