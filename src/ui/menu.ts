// Главное меню: космический фон, крыса-безумный учёный с репликами, список стендов,
// превью схемы и запуск. Свой лабиринт — кнопкой или перетаскиванием .txt.

import { TRAINING_FACTORS, parseTrainingFactor, type TrainingFactor } from '../core/hints.ts';
import { EXIT, START, WALL, type Maze } from '../core/maze.ts';
import { shortestPathLength } from '../core/pathfinding.ts';
import { TILE_METERS } from '../game/config.ts';
import { loadUserFile, type MazeEntry } from '../mazes.ts';
import ratSvg from './art/rat.svg?raw';
import spaceSvg from './art/space.svg?raw';
import { el } from './dom.ts';

/** Картинка из src/ui/art: SVG вставляется в страницу, чтобы его части анимировались стилями. */
function art(className: string, svg: string): HTMLDivElement {
  const wrap = el('div', { className });
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = svg;
  return wrap;
}

type Level = 'easy' | 'mid' | 'hard' | 'custom';

/** Уровень по свободному тексту поля «Сложность» из файла карты. */
function difficultyLevel(difficulty: string): Level {
  const d = difficulty.toLowerCase();
  if (d.includes('лёгк') || d.includes('легк')) return 'easy';
  if (d.includes('средн')) return 'mid';
  if (d.includes('сложн')) return 'hard';
  return 'custom';
}

const RAT_PHRASES: Record<Level, string> = {
  easy: 'Шлюз-01? Пф, пятиминутное приключение! Заходим и выходим — за сыром!',
  mid: 'Кольца на орбите? Ха! Через мои трубы срежем пол-корабля!',
  hard: 'Звездолёт «Гамма»! Врубай мозги — сыр сам себя не украдёт!',
  custom: 'Картон, наука и космический сыр — идеальный план!',
};

/** Реплика крысы-учёного про выбранный стенд. */
function ratPhrase(entry: MazeEntry | undefined): string {
  if (!entry) return 'Закидывай схему — проверим, кто тут гений!';
  if (!entry.maze) return 'Чертёж битый! Тащи нормальную карту отсека!';
  if (entry.id === '02b-hatfield') return 'Хетфилд-1840? Британская классика — но против моих труб не устоит!';
  return RAT_PHRASES[difficultyLevel(entry.maze.difficulty)];
}

const FACTOR_STORAGE_KEY = 'ratlab.factor';

function loadSavedFactor(): TrainingFactor | undefined {
  try {
    return parseTrainingFactor(localStorage.getItem(FACTOR_STORAGE_KEY));
  } catch {
    return undefined;
  }
}

function saveFactor(factor: TrainingFactor | undefined): void {
  try {
    if (factor === undefined) localStorage.removeItem(FACTOR_STORAGE_KEY);
    else localStorage.setItem(FACTOR_STORAGE_KEY, String(factor));
  } catch { /* приватный режим или запрет хранилища */ }
}

export class MainMenu {
  readonly root: HTMLDivElement;
  private readonly entries: MazeEntry[];
  private readonly controller = new AbortController();
  private selected = 0;
  private factor: TrainingFactor | undefined;
  private readonly list = el('div', { className: 'maze-list' });
  private readonly details = el('div', { className: 'details' });
  private readonly factorButtons = el('div', { className: 'factor-buttons' });
  private readonly speech = el('div', { className: 'rat-speech' });
  private readonly startButton: HTMLButtonElement;
  private readonly onStart: (maze: Maze, factor?: TrainingFactor) => void;

  constructor(
    entries: MazeEntry[],
    onStart: (maze: Maze, factor?: TrainingFactor) => void,
    initialFactor?: TrainingFactor,
  ) {
    this.entries = [...entries];
    this.onStart = onStart;
    this.factor = initialFactor ?? loadSavedFactor();
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = '.txt,text/plain';
    fileInput.className = 'hidden';
    fileInput.addEventListener('change', () => {
      if (fileInput.files?.length) void this.addFiles([...fileInput.files]);
      fileInput.value = '';
    });

    const hero = el('div', { className: 'menu-hero' },
      el('div', { className: 'rat-mascot' }, art('rat-art', ratSvg)),
      el('div', { className: 'hero-title' },
        el('div', { className: 'hero-badge', text: 'КОСМО-ЛАБОРАТОРИЯ · БОРТ C-137' }),
        el('h1', { text: 'RatLab' }),
        el('p', { className: 'subtitle', text: 'Космический картонный лабиринт — испытание для гениальной крысы' }),
        this.speech,
      ),
    );

    const factorBar = el('div', { className: 'factor-bar' },
      el('span', { className: 'factor-label', text: 'Таблица умножения:' }),
      this.factorButtons,
    );

    this.startButton = el('button', { className: 'start', text: 'Погнали за сыром!', onClick: () => this.start() });
    this.root = el('div', { className: 'menu' },
      art('space-backdrop', spaceSvg),
      hero,
      el('div', { className: 'menu-body' }, this.list, this.details),
      factorBar,
      el('div', { className: 'menu-buttons' },
        el('button', { className: 'secondary', text: 'Открыть файл…', onClick: () => fileInput.click() }),
        this.startButton),
      el('p', { className: 'footnote' },
        'Свой стенд — текстовый файл в формате YZL: откройте его кнопкой',
        el('span', { className: 'desktop-only', text: ' или перетащите в окно' }),
        '.',
      ),
      fileInput,
    );
    this.setupDragAndDrop();
    window.addEventListener('keydown', (e) => this.onKey(e), { signal: this.controller.signal });
    this.renderFactors();
    this.render();
  }

  get visible(): boolean { return !this.root.classList.contains('hidden'); }
  show(): void { this.root.classList.remove('hidden'); this.startButton.focus(); }
  hide(): void { this.root.classList.add('hidden'); }

  dispose(): void {
    this.controller.abort();
    document.body.classList.remove('drop-target');
  }

  private start(): void {
    const maze = this.entries[this.selected]?.maze;
    if (maze) this.onStart(maze, this.factor);
  }

  private renderFactors(): void {
    const options: readonly (TrainingFactor | undefined)[] = [undefined, ...TRAINING_FACTORS];
    this.factorButtons.replaceChildren(...options.map((value) => {
      const active = this.factor === value;
      const classes = ['factor-btn'];
      if (value === undefined) classes.push('factor-btn-all');
      if (active) classes.push('selected');
      const b = el('button', {
        className: classes.join(' '),
        text: value === undefined ? 'Все' : `×${value}`,
        onClick: () => {
          this.factor = value;
          saveFactor(value);
          this.renderFactors();
        },
      });
      b.setAttribute('aria-pressed', String(active));
      return b;
    }));
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.visible || this.entries.length === 0) return;
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      const n = this.entries.length;
      this.selected = (this.selected + (e.code === 'ArrowDown' ? 1 : n - 1)) % n;
      this.render();
      e.preventDefault();
    } else if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
      this.start();
    }
  }

  private async addFiles(files: File[]): Promise<void> {
    for (const f of files) {
      this.entries.push(await loadUserFile(f));
      this.selected = this.entries.length - 1;
    }
    this.render();
  }

  private setupDragAndDrop(): void {
    const target = document.body;
    const { signal } = this.controller;
    target.addEventListener('dragover', (e) => {
      if (!this.visible) return;
      e.preventDefault();
      target.classList.add('drop-target');
    }, { signal });
    target.addEventListener('dragleave', () => target.classList.remove('drop-target'), { signal });
    target.addEventListener('drop', (e) => {
      target.classList.remove('drop-target');
      if (!this.visible || !e.dataTransfer?.files.length) return;
      e.preventDefault();
      void this.addFiles([...e.dataTransfer.files]);
    }, { signal });
  }

  private render(): void {
    this.list.replaceChildren(...this.entries.map((entry, i) => {
      const b = el('button', {
        className: 'maze-item',
        onClick: () => {
          this.selected = i;
          this.render();
        },
      });
      if (entry.maze) {
        const { name, difficulty } = entry.maze;
        b.append(el('span', { className: 'maze-item-title', text: name }));
        if (difficulty) b.append(el('span', { className: `diff-pill diff-${difficultyLevel(difficulty)}`, text: difficulty }));
      } else {
        b.textContent = `${entry.fileName} — ошибка`;
        b.classList.add('broken');
      }
      if (i === this.selected) b.classList.add('selected');
      return b;
    }));
    const entry = this.entries[this.selected];
    this.speech.textContent = ratPhrase(entry);
    this.startButton.disabled = !entry?.maze;
    if (!entry) {
      this.details.replaceChildren(
        el('h2', { text: 'Лабиринтов нет' }),
        el('p', { className: 'info', text: 'Откройте файл лабиринта кнопкой ниже.' }),
      );
    } else if (entry.maze) {
      const m = entry.maze;
      const steps = shortestPathLength(m) ?? 0;
      const info = [m.difficulty, `${m.width}×${m.height} клеток`, `до шлюза ≈ ${(steps * TILE_METERS).toFixed(1)} м`]
        .filter(Boolean)
        .join(' · ');
      this.details.replaceChildren(
        el('div', { className: 'preview-frame' }, preview(m)),
        el('h2', { text: m.name }),
        el('p', { className: 'info', text: info }),
        el('p', { className: 'description', text: m.description }),
      );
    } else {
      this.details.replaceChildren(
        el('h2', { text: entry.fileName }),
        el('p', { className: 'info', text: 'Файл не удалось загрузить:' }),
        el('p', { className: 'error-text', text: entry.error ?? '' }),
      );
    }
  }
}

/** Схема картинкой, по пикселю на клетку: картон, столешница, старт и выход. */
function preview(maze: Maze): HTMLCanvasElement {
  const canvas = el('canvas', { className: 'preview' });
  canvas.width = maze.width;
  canvas.height = maze.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(maze.width, maze.height);
  maze.grid.forEach((row, r) => [...row].forEach((ch, c) => {
    const [R, G, B] = ch === WALL ? [184, 134, 78]
      : ch === START ? [238, 102, 74]
        : ch === EXIT ? [255, 212, 64]
          : [228, 234, 240];
    const i = 4 * (r * maze.width + c);
    img.data.set([R, G, B, 255], i);
  }));
  ctx.putImageData(img, 0, 0);
  const scale = Math.max(1, Math.floor(Math.min(440 / maze.width, 230 / maze.height)));
  canvas.style.setProperty('--preview-w', `${maze.width * scale}px`);
  canvas.style.setProperty('--preview-ratio', String(maze.width / maze.height));
  canvas.style.aspectRatio = `${maze.width} / ${maze.height}`;
  return canvas;
}
