// Главное меню: космический фон, крыса-безумный учёный с репликами,
// карусель карточек-чертежей, выбор таблицы умножения и запуск.
// Свой лабиринт — кнопкой или перетаскиванием .txt.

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
  easy: 'Разминка для моих усов! Забежим на минутку, и сыр наш!',
  mid: 'Вот это уже интересно! Картон, трубы и таблица умножения. Погнали!',
  hard: 'Вот это масштаб! Только гениальная крыса выйдет отсюда с сыром!',
  custom: 'Картон, наука и космический сыр — идеальный план!',
};

/** Реплика крысы-учёного про выбранный стенд: поле speech из файла или фраза по сложности. */
function ratPhrase(entry: MazeEntry | undefined): string {
  if (!entry) return 'Закидывай схему — проверим, кто тут гений!';
  if (!entry.maze) return 'Чертёж битый! Тащи нормальную карту отсека!';
  return entry.maze.speech || RAT_PHRASES[difficultyLevel(entry.maze.difficulty)];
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

const FOLDER_ICON_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>`;
const CHEVRON_LEFT_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;
const CHEVRON_RIGHT_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;

export class MainMenu {
  readonly root: HTMLDivElement;
  private readonly entries: MazeEntry[];
  private readonly controller = new AbortController();
  private selected = 0;
  private factor: TrainingFactor | undefined;
  private cards: HTMLElement[] = [];
  private dotButtons: HTMLButtonElement[] = [];
  private scrollRaf = 0;
  private programmaticUntil = 0;

  private readonly track = el('div', { className: 'carousel-track' });
  private readonly dots = el('div', { className: 'carousel-dots' });
  private readonly prevButton: HTMLButtonElement;
  private readonly nextButton: HTMLButtonElement;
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
      el('div', { className: 'hero-dialog' },
        el('div', { className: 'hero-brand' },
          el('h1', { text: 'RatLab' }),
          el('span', { className: 'hero-badge', text: 'БОРТ C-137' }),
        ),
        this.speech,
      ),
    );

    this.prevButton = el('button', {
      className: 'carousel-nav carousel-prev',
      onClick: () => this.step(-1),
    });
    this.prevButton.innerHTML = CHEVRON_LEFT_SVG;
    this.prevButton.setAttribute('aria-label', 'Предыдущий лабиринт');

    this.nextButton = el('button', {
      className: 'carousel-nav carousel-next',
      onClick: () => this.step(1),
    });
    this.nextButton.innerHTML = CHEVRON_RIGHT_SVG;
    this.nextButton.setAttribute('aria-label', 'Следующий лабиринт');

    const carousel = el('div', { className: 'carousel-stage' },
      el('div', { className: 'carousel-viewport' },
        this.prevButton,
        this.track,
        this.nextButton,
      ),
      this.dots,
    );

    const fileButton = el('button', {
      className: 'secondary file-btn',
      onClick: () => fileInput.click(),
    });
    fileButton.title = 'Открыть свой файл лабиринта (.txt)';
    fileButton.setAttribute('aria-label', 'Открыть файл лабиринта');
    const iconWrap = el('span', { className: 'file-btn-icon' });
    iconWrap.innerHTML = FOLDER_ICON_SVG;
    fileButton.append(iconWrap, el('span', { className: 'file-btn-label', text: 'Файл .txt' }));

    this.startButton = el('button', {
      className: 'start',
      text: 'Погнали за сыром!',
      onClick: () => this.start(),
    });

    const dock = el('div', { className: 'menu-dock' },
      el('div', { className: 'factor-group' },
        el('span', { className: 'factor-label', text: 'Таблица:' }),
        this.factorButtons,
      ),
      el('div', { className: 'dock-actions' }, fileButton, this.startButton),
    );

    this.root = el('div', { className: 'menu' },
      art('space-backdrop', spaceSvg),
      hero,
      carousel,
      dock,
      el('p', { className: 'footnote desktop-only', text: 'Свой стенд в формате YZL можно открыть кнопкой или просто перетащить .txt в окно.' }),
      fileInput,
    );

    this.setupCarouselEvents();
    this.setupDragAndDrop();
    window.addEventListener('keydown', (e) => this.onKey(e), { signal: this.controller.signal });
    window.addEventListener('resize', () => this.centerSelected('instant'), { signal: this.controller.signal });

    this.renderFactors();
    this.rebuildCards();
    this.updateSelection();
  }

  get visible(): boolean { return !this.root.classList.contains('hidden'); }

  show(): void {
    this.root.classList.remove('hidden');
    requestAnimationFrame(() => this.centerSelected('instant'));
  }

  hide(): void { this.root.classList.add('hidden'); }

  dispose(): void {
    if (this.scrollRaf) cancelAnimationFrame(this.scrollRaf);
    this.controller.abort();
    document.body.classList.remove('drop-target');
  }

  private start(): void {
    const maze = this.entries[this.selected]?.maze;
    if (maze) this.onStart(maze, this.factor);
  }

  private step(delta: number): void {
    const n = this.entries.length;
    if (n <= 1) return;
    this.select((this.selected + delta + n) % n, 'smooth');
  }

  private select(index: number, scroll: 'smooth' | 'instant' | 'none' = 'smooth'): void {
    if (this.entries.length === 0) return;
    const clamped = Math.max(0, Math.min(this.entries.length - 1, index));
    this.selected = clamped;
    this.updateSelection();
    if (scroll !== 'none') this.centerSelected(scroll);
  }

  private centerSelected(behavior: ScrollBehavior): void {
    const card = this.cards[this.selected];
    if (!card || this.track.clientWidth === 0) return;
    const targetLeft = card.offsetLeft + card.offsetWidth / 2 - this.track.clientWidth / 2;
    this.programmaticUntil = performance.now() + (behavior === 'smooth' ? 420 : 80);
    this.track.scrollTo({ left: Math.max(0, targetLeft), behavior });
  }

  private setupCarouselEvents(): void {
    const { signal } = this.controller;
    this.track.addEventListener('scroll', () => {
      if (performance.now() < this.programmaticUntil) return;
      if (this.scrollRaf) return;
      this.scrollRaf = requestAnimationFrame(() => {
        this.scrollRaf = 0;
        this.syncSelectedFromScroll();
      });
    }, { signal, passive: true });
  }

  private syncSelectedFromScroll(): void {
    if (this.cards.length === 0) return;
    const center = this.track.scrollLeft + this.track.clientWidth / 2;
    let best = this.selected;
    let bestDist = Infinity;
    this.cards.forEach((card, i) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const d = Math.abs(cardCenter - center);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    if (best !== this.selected) {
      this.selected = best;
      this.updateSelection();
    }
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
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
      this.step(1);
      e.preventDefault();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
      this.step(-1);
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
    this.rebuildCards();
    this.updateSelection();
    requestAnimationFrame(() => this.centerSelected('smooth'));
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

  private rebuildCards(): void {
    if (this.entries.length === 0) {
      this.cards = [];
      this.dotButtons = [];
      this.track.replaceChildren(
        el('div', { className: 'maze-card selected empty-card' },
          el('h2', { text: 'Лабиринтов нет' }),
          el('p', { className: 'description', text: 'Откройте файл лабиринта кнопкой «Файл .txt» ниже.' }),
        ),
      );
      this.dots.replaceChildren();
      return;
    }

    this.cards = this.entries.map((entry, i) => {
      const card = el('article', {
        className: 'maze-card',
        onClick: () => {
          if (i !== this.selected) this.select(i, 'smooth');
        },
      });
      card.tabIndex = 0;
      card.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (i !== this.selected) this.select(i, 'smooth');
          else this.start();
        }
      });

      if (entry.maze) {
        const m = entry.maze;
        const steps = shortestPathLength(m) ?? 0;
        const metaText = `${m.width}×${m.height} · ≈ ${(steps * TILE_METERS).toFixed(1)} м`;
        const metaRow = el('div', { className: 'card-meta' });
        if (m.difficulty) {
          metaRow.append(el('span', { className: `diff-pill diff-${difficultyLevel(m.difficulty)}`, text: m.difficulty }));
        }
        metaRow.append(el('span', { className: 'card-stats', text: metaText }));

        card.append(
          el('div', { className: 'card-preview-box' },
            el('div', { className: 'preview-frame' }, preview(m)),
          ),
          el('div', { className: 'card-body' },
            el('h2', { text: m.name }),
            metaRow,
            el('p', { className: 'description', text: m.description }),
          ),
        );
      } else {
        card.classList.add('broken');
        card.append(
          el('div', { className: 'card-body' },
            el('h2', { text: entry.fileName }),
            el('p', { className: 'card-stats', text: 'Файл не удалось загрузить:' }),
            el('p', { className: 'error-text', text: entry.error ?? '' }),
          ),
        );
      }
      return card;
    });

    this.dotButtons = this.entries.map((entry, i) => {
      const dot = el('button', {
        className: 'carousel-dot',
        onClick: () => this.select(i, 'smooth'),
      });
      const label = entry.maze?.name ?? entry.fileName;
      dot.setAttribute('aria-label', label);
      dot.title = label;
      return dot;
    });

    this.track.replaceChildren(...this.cards);
    this.dots.replaceChildren(...this.dotButtons);
  }

  private updateSelection(): void {
    const n = this.entries.length;
    this.cards.forEach((card, i) => {
      const delta = i - this.selected;
      card.classList.toggle('selected', delta === 0);
      card.classList.toggle('neighbor-left', delta === -1);
      card.classList.toggle('neighbor-right', delta === 1);
      card.setAttribute('aria-current', delta === 0 ? 'true' : 'false');
    });
    this.dotButtons.forEach((dot, i) => {
      const active = i === this.selected;
      dot.classList.toggle('selected', active);
      dot.setAttribute('aria-pressed', String(active));
    });
    const hasMany = n > 1;
    this.prevButton.disabled = !hasMany;
    this.nextButton.disabled = !hasMany;
    this.prevButton.classList.toggle('hidden', !hasMany);
    this.nextButton.classList.toggle('hidden', !hasMany);

    const entry = this.entries[this.selected];
    this.speech.textContent = ratPhrase(entry);
    this.startButton.disabled = !entry?.maze;
  }
}

/** Схема картинкой с целочисленным масштабом тайлов: картон, столешница, старт и выход. */
function preview(maze: Maze): HTMLCanvasElement {
  const scale = Math.max(4, Math.floor(520 / Math.max(maze.width, maze.height)));
  const canvas = el('canvas', { className: 'preview' });
  canvas.width = maze.width * scale;
  canvas.height = maze.height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e4eaf0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  maze.grid.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === WALL) ctx.fillStyle = '#b8864e';
    else if (ch === START) ctx.fillStyle = '#ee664a';
    else if (ch === EXIT) ctx.fillStyle = '#ffd440';
    else return;
    ctx.fillRect(c * scale, r * scale, scale, scale);
  }));
  canvas.style.aspectRatio = `${maze.width} / ${maze.height}`;
  return canvas;
}
