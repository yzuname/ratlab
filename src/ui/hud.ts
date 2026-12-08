// Игровой HUD: таймер, подсказки, панель ввода кода двери, полупрозрачные крысиные усы; окна паузы и победы.

import type { Door } from '../core/tubes.ts';
import { el, formatTime } from './dom.ts';

/** SVG усов одной стороны: кривые заданы для правой (корень у мордочки, x ≈ 0), левая — их зеркало. */
function whiskersSvg(side: 'left' | 'right'): string {
  const W = 320;
  const H = 180;
  const mx = (x: number) => (side === 'right' ? x : W - x);
  // x0, y0, контрольная точка, x1, y1, толщина
  const paths = [
    [2, 174, 118, 96, 278, 56, 2.3],
    [2, 178, 128, 122, 308, 102, 2.0],
    [2, 182, 120, 148, 286, 144, 1.75],
    [6, 186, 98, 168, 224, 172, 1.45],
  ].map(([x0, y0, cx, cy, x1, y1, width]) =>
    `<path d="M ${mx(x0)} ${y0} Q ${mx(cx)} ${cy} ${mx(x1)} ${y1}" stroke-width="${width}"/>`);
  return `
    <svg class="whisker-side ${side}" viewBox="0 0 ${W} ${H}" fill="none" stroke="url(#whisker-grad-${side})" stroke-linecap="round">
      <defs>
        <linearGradient id="whisker-grad-${side}" gradientUnits="userSpaceOnUse" x1="${mx(0)}" y1="${H}" x2="${mx(W)}" y2="70">
          <stop offset="0%" stop-color="#f7f5ef" stop-opacity="0.52"/>
          <stop offset="100%" stop-color="#f7f5ef" stop-opacity="0.14"/>
        </linearGradient>
      </defs>
      ${paths.join('')}
    </svg>`;
}

export interface HudActions {
  onPause: () => void;
  onDoorDigit: (digit: string) => void;
  onDoorBackspace: () => void;
  onDoorSubmit: () => void;
}

const KEYPAD_KEYS: readonly { label: string; kind: 'digit' | 'erase' | 'submit'; ariaLabel?: string }[] = [
  { label: '1', kind: 'digit' },
  { label: '2', kind: 'digit' },
  { label: '3', kind: 'digit' },
  { label: '4', kind: 'digit' },
  { label: '5', kind: 'digit' },
  { label: '6', kind: 'digit' },
  { label: '7', kind: 'digit' },
  { label: '8', kind: 'digit' },
  { label: '9', kind: 'digit' },
  { label: '⌫', kind: 'erase', ariaLabel: 'Стереть' },
  { label: '0', kind: 'digit' },
  { label: '✓', kind: 'submit', ariaLabel: 'Проверить' },
];

export class Hud {
  readonly root = el('div', { className: 'hud hidden' });
  private readonly whiskers = el('div', { className: 'whiskers' });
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
  private readonly doorKeypad = el('div', { className: 'door-keypad' });
  private whiskersOn = true;
  private touchMode = false;
  private doorShown = '';   // состояние двери на панели; пусто — панель скрыта

  constructor(actions: HudActions) {
    const pauseBtn = el('button', { className: 'pause-btn', onClick: () => actions.onPause() });
    pauseBtn.type = 'button';
    pauseBtn.tabIndex = -1;
    pauseBtn.setAttribute('aria-label', 'Пауза');
    pauseBtn.title = 'Пауза (Esc)';
    pauseBtn.innerHTML =
      '<svg class="pause-icon" viewBox="0 0 24 24" aria-hidden="true">' +
      '<rect x="5" y="4" width="5" height="16" rx="1.5"/>' +
      '<rect x="14" y="4" width="5" height="16" rx="1.5"/>' +
      '</svg>';

    const topBar = el('div', { className: 'hud-top' },
      this.timer,
      el('div', { className: 'hud-right' }, this.name, pauseBtn),
    );

    for (const key of KEYPAD_KEYS) {
      const btn = el('button', {
        className: key.kind === 'digit' ? 'door-key' : `door-key door-key-${key.kind}`,
        text: key.label,
        onClick: () => {
          if (key.kind === 'digit') actions.onDoorDigit(key.label);
          else if (key.kind === 'erase') actions.onDoorBackspace();
          else actions.onDoorSubmit();
        },
      });
      btn.type = 'button';
      btn.tabIndex = -1;
      if (key.ariaLabel) btn.setAttribute('aria-label', key.ariaLabel);
      this.doorKeypad.append(btn);
    }

    const inputField = el('span', { className: 'door-input' }, this.doorDigits, this.doorCaret);
    const row = el('div', { className: 'door-row' }, this.doorExpr, inputField);
    this.doorBox.append(this.doorTitle, row, this.doorStatus, this.doorKeypad);
    this.whiskers.innerHTML = whiskersSvg('left') + whiskersSvg('right');
    this.root.append(this.whiskers, topBar, this.doorBox, this.lockHint, this.hint);
  }

  get whiskersEnabled(): boolean { return this.whiskersOn; }

  toggleWhiskers(): void {
    this.whiskersOn = !this.whiskersOn;
    this.whiskers.classList.toggle('hidden', !this.whiskersOn);
  }

  /** В сенсорном режиме скрывает десктопные подсказки про мышь и WASD. */
  setTouchMode(enabled: boolean): void {
    this.touchMode = enabled;
    this.hint.classList.toggle('hidden', enabled);
    this.lockHint.classList.toggle('hidden', enabled);
    this.doorShown = '';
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

  /** Панель ввода кода: запертая дверь рядом (шлюз или труба) либо только что открытая. */
  updateDoor(door: Door | undefined): void {
    const shown = door
      ? `${this.touchMode ? 1 : 0}|${door.kind}|${door.task.expr}|${door.state}|${door.input}|${door.feedback}`
      : '';
    if (shown === this.doorShown) return;
    this.doorShown = shown;
    const box = this.doorBox.classList;
    box.remove('wrong', 'correct', 'tube');
    box.toggle('hidden', !door);
    this.root.classList.toggle('door-open', Boolean(door));
    if (!door) return;

    const tube = door.kind === 'tube';
    const unlocked = door.state !== 'locked';
    const wrong = door.feedback === 'wrong';
    if (unlocked) {
      this.doorTitle.textContent = tube ? 'ТРУБА ОТКРЫТА!' : 'ШЛЮЗ ОТКРЫТ!';
      this.doorStatus.textContent = tube ? 'Верно! Забегай внутрь трубы!' : 'Верно! Дверь открывается — вперёд за сыром!';
    } else {
      this.doorTitle.textContent = door.kind === 'tube' ? `ТРУБА · СРЕЗКА (−${door.skipSteps} ШАГОВ)` : 'ШЛЮЗ ЗАПЕРТ · ВВЕДИТЕ ОТВЕТ';
      this.doorStatus.textContent = wrong
        ? 'Неверно — попробуйте ещё раз'
        : this.touchMode
          ? 'Наберите ответ · ✓ — проверить'
          : 'Введите ответ цифрами · Backspace — стереть · Enter — проверить';
    }
    this.doorExpr.textContent = `${door.task.expr} =`;
    this.doorDigits.textContent = unlocked ? `✓ ${door.task.answer}` : door.input;
    this.doorCaret.classList.toggle('hidden', unlocked);
    this.doorKeypad.classList.toggle('hidden', unlocked);

    box.toggle('tube', tube);
    box.toggle('correct', unlocked);
    if (wrong && !unlocked) {
      void this.doorBox.offsetWidth;   // перезапуск анимации встряски при повторной ошибке
      box.add('wrong');
    }
  }

  update(elapsed: number, mouseLocked: boolean, timeSec: number, scurryPhase: number, scurryAmount: number): void {
    this.timer.textContent = formatTime(elapsed);
    const doorVisible = this.doorShown !== '';
    this.hint.classList.toggle('faded', elapsed > 9 || doorVisible);
    this.lockHint.classList.toggle('faded', mouseLocked || doorVisible);

    if (this.whiskersOn) {
      // Усы подёргиваются от корня у мордочки: дыхание и ритм бега.
      const [left, right] = this.whiskers.children as HTMLCollectionOf<SVGSVGElement>;
      const idle = Math.sin(timeSec * 3.2) * 0.9 + Math.sin(timeSec * 7.8) * 0.35;
      const runSway = Math.sin(scurryPhase) * 2.8 * scurryAmount;
      const runBob = Math.abs(Math.sin(scurryPhase)) * 5.0 * scurryAmount;
      left.style.transform = `translateY(${runBob.toFixed(1)}px) rotate(${(idle + runSway).toFixed(2)}deg)`;
      right.style.transform = `translateY(${runBob.toFixed(1)}px) rotate(${(-idle + runSway).toFixed(2)}deg)`;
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
}
