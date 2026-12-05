// Главное меню: мультяшный космос, брутальная крыса-безумный учёный в лабораторном халате,
// встроенные стенды, превью схемы и запуск. Свой лабиринт — кнопкой или перетаскиванием .txt.

import { EXIT, HEDGE, START, type Maze } from '../core/maze.ts';
import { shortestPathLength } from '../core/pathfinding.ts';
import { TILE_METERS } from '../game/config.ts';
import { loadUserFile, type MazeEntry } from '../mazes.ts';
import { el } from './dom.ts';

/** Декоративный космический фон в мультяшном стиле: звёзды, планета с кольцами, ракета и сырная луна. */
function buildSpaceBackdropSvg(): HTMLDivElement {
  const wrap = el('div', { className: 'space-backdrop' });
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `
    <svg class="space-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <!-- Звёздное поле и четырёхлучевые искорки -->
      <g class="space-stars" fill="#fff6cf">
        <circle cx="96" cy="92" r="2.8" opacity="0.8"/>
        <circle cx="240" cy="64" r="2" opacity="0.65"/>
        <circle cx="420" cy="128" r="2.4" opacity="0.7"/>
        <circle cx="660" cy="54" r="2.2" opacity="0.6"/>
        <circle cx="910" cy="86" r="2.8" opacity="0.8"/>
        <circle cx="1110" cy="58" r="2.2" opacity="0.7"/>
        <circle cx="1355" cy="112" r="3" opacity="0.85"/>
        <circle cx="128" cy="390" r="2.5" opacity="0.7"/>
        <circle cx="62" cy="610" r="3" opacity="0.75"/>
        <circle cx="1370" cy="430" r="2.5" opacity="0.75"/>
        <circle cx="1315" cy="680" r="2.8" opacity="0.7"/>
        <circle cx="290" cy="835" r="2.2" opacity="0.6"/>
        <circle cx="1090" cy="830" r="2.6" opacity="0.7"/>
        <!-- Четырёхлучевые звёздочки -->
        <path class="star-twinkle t1" d="M 182 146 L 186 158 L 198 162 L 186 166 L 182 178 L 178 166 L 166 162 L 178 158 Z" fill="#9bf5ff"/>
        <path class="star-twinkle t2" d="M 1035 128 L 1038 137 L 1047 140 L 1038 143 L 1035 152 L 1032 143 L 1023 140 L 1032 137 Z" fill="#ffe26a"/>
        <path class="star-twinkle t3" d="M 1365 560 L 1369 571 L 1380 575 L 1369 579 L 1365 590 L 1361 579 L 1350 575 L 1361 571 Z" fill="#7dff9b"/>
        <path class="star-twinkle t2" d="M 92 742 L 95 751 L 104 754 L 95 757 L 92 766 L 89 757 L 80 754 L 89 751 Z" fill="#ffe26a"/>
      </g>

      <!-- Мультяшная планета с кольцами (справа вверху) -->
      <g class="space-planet-wrap">
        <g transform="translate(1258, 178) rotate(-14)">
          <ellipse cx="0" cy="4" rx="112" ry="26" fill="none" stroke="#101a28" stroke-width="14"/>
          <ellipse cx="0" cy="4" rx="112" ry="26" fill="none" stroke="#ffd859" stroke-width="7"/>
          <circle cx="0" cy="0" r="58" fill="#ff844b" stroke="#101a28" stroke-width="5"/>
          <path d="M -46 -20 Q -5 -32 45 -18" fill="none" stroke="#ffb673" stroke-width="9" stroke-linecap="round" opacity="0.7"/>
          <path d="M -52 10 Q 0 0 52 14" fill="none" stroke="#d95b32" stroke-width="10" stroke-linecap="round" opacity="0.65"/>
          <circle cx="-18" cy="-22" r="9" fill="#d95b32" opacity="0.45"/>
          <circle cx="20" cy="22" r="12" fill="#d95b32" opacity="0.4"/>
          <!-- Передняя дуга кольца поверх планеты -->
          <path d="M -112 4 A 112 26 0 0 0 112 4" fill="none" stroke="#101a28" stroke-width="14"/>
          <path d="M -112 4 A 112 26 0 0 0 112 4" fill="none" stroke="#63e6ff" stroke-width="7"/>
        </g>
      </g>

      <!-- Мультяшная ракета с пунктирным следом (слева вверху) -->
      <g class="space-rocket-wrap">
        <path d="M -20 305 Q 68 242 132 184" fill="none" stroke="rgba(130, 232, 255, 0.42)" stroke-width="4" stroke-dasharray="10 10" stroke-linecap="round"/>
        <g transform="translate(142, 172) rotate(42)">
          <!-- Огонёк двигателя -->
          <path class="rocket-flame" d="M -10 38 Q 0 74 10 38 Q 0 52 -10 38 Z" fill="#ff7324" stroke="#101a28" stroke-width="3" stroke-linejoin="round"/>
          <path class="rocket-flame" d="M -5 38 Q 0 58 5 38 Z" fill="#ffe761"/>
          <!-- Стабилизаторы -->
          <path d="M -18 14 L -34 36 L -14 32 Z" fill="#ff5454" stroke="#101a28" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M 18 14 L 34 36 L 14 32 Z" fill="#ff5454" stroke="#101a28" stroke-width="3.5" stroke-linejoin="round"/>
          <!-- Корпус ракеты -->
          <path d="M 0 -46 C 20 -24 22 10 16 34 L -16 34 C -22 10 -20 -24 0 -46 Z"
            fill="#f4f8fc" stroke="#101a28" stroke-width="4" stroke-linejoin="round"/>
          <!-- Красный нос -->
          <path d="M 0 -46 C 10 -34 14 -22 16 -14 L -16 -14 C -14 -22 -10 -34 0 -46 Z"
            fill="#ff5454" stroke="#101a28" stroke-width="3.5" stroke-linejoin="round"/>
          <!-- Иллюминатор -->
          <circle cx="0" cy="4" r="10.5" fill="#63e6ff" stroke="#101a28" stroke-width="3.5"/>
          <circle cx="-3" cy="1" r="3" fill="#ffffff" opacity="0.8"/>
          <!-- Сопло -->
          <rect x="-11" y="32" width="22" height="7" rx="2" fill="#3a526e" stroke="#101a28" stroke-width="3"/>
        </g>
      </g>

      <!-- Маленькая «сырная луна» в левом нижнем углу -->
      <g class="space-moon-wrap">
        <g transform="translate(112, 790) rotate(-12)">
          <circle cx="0" cy="0" r="46" fill="#ffd859" stroke="#101a28" stroke-width="4.5"/>
          <circle cx="-16" cy="-12" r="10" fill="#e5a928" stroke="#101a28" stroke-width="2.5"/>
          <circle cx="14" cy="12" r="12" fill="#e5a928" stroke="#101a28" stroke-width="2.5"/>
          <circle cx="16" cy="-16" r="6" fill="#e5a928" stroke="#101a28" stroke-width="2"/>
          <circle cx="-12" cy="20" r="6.5" fill="#e5a928" stroke="#101a28" stroke-width="2"/>
        </g>
      </g>

      <!-- Мини-летающая тарелка в правом нижнем углу -->
      <g class="space-ufo-wrap">
        <g transform="translate(1310, 770) rotate(9)">
          <path d="M -26 -2 Q 0 -34 26 -2 Z" fill="rgba(126, 244, 255, 0.78)" stroke="#101a28" stroke-width="3.5"/>
          <ellipse cx="0" cy="2" rx="46" ry="13" fill="#7c96b2" stroke="#101a28" stroke-width="4"/>
          <circle cx="-24" cy="3" r="4" fill="#6cff87" stroke="#101a28" stroke-width="2"/>
          <circle cx="0" cy="6" r="4" fill="#ffe26a" stroke="#101a28" stroke-width="2"/>
          <circle cx="24" cy="3" r="4" fill="#ff738f" stroke="#101a28" stroke-width="2"/>
        </g>
      </g>
    </svg>
  `;
  return wrap;
}

/**
 * Рисует брутальную мультяшную крысу-безумного учёного в стиле Рика:
 * растрёпанная колючая голубая шевелюра, дерзкая монобровь и прищур, надкусанное ухо,
 * распахнутый белый халат поверх бирюзовой футболки, портал-бластер и кусок сыра на фоне зелёного портала.
 */
function buildRatMascotSvg(): HTMLDivElement {
  const wrap = el('div', { className: 'rat-art' });
  wrap.innerHTML = `
    <svg class="rat-svg" viewBox="0 0 236 226" aria-hidden="true">
      <!-- Светящийся научно-фантастический зелёный портал позади крысы -->
      <g class="rat-portal" transform="translate(118, 114)">
        <ellipse cx="0" cy="0" rx="92" ry="96" fill="#23b848" stroke="#101a28" stroke-width="4.5"/>
        <ellipse cx="0" cy="0" rx="76" ry="80" fill="#52ed68"/>
        <ellipse cx="-4" cy="-3" rx="56" ry="60" fill="#a8ff70"/>
        <path d="M -68 -14 Q -32 -66 28 -58 M 66 18 Q 28 68 -36 56 M -48 44 Q -62 0 -22 -42 M 46 -40 Q 64 4 22 48"
          fill="none" stroke="#1b8f38" stroke-width="6" stroke-linecap="round" opacity="0.65"/>
        <circle cx="-64" cy="-42" r="7" fill="#d7ff82"/>
        <circle cx="68" cy="40" r="6" fill="#d7ff82"/>
        <circle cx="64" cy="-50" r="5" fill="#7dff9b"/>
      </g>

      <ellipse cx="118" cy="212" rx="64" ry="9" fill="rgba(8, 16, 28, 0.48)"/>

      <!-- Хвост с уверенным завитком -->
      <path class="rat-tail" d="M 150 180 C 188 184, 212 162, 204 136 C 199 121, 185 123, 188 136"
        fill="none" stroke="#151d2b" stroke-width="12" stroke-linecap="round"/>
      <path class="rat-tail" d="M 150 180 C 188 184, 212 162, 204 136 C 199 121, 185 123, 188 136"
        fill="none" stroke="#f299ae" stroke-width="6.5" stroke-linecap="round"/>

      <!-- Лапки снизу -->
      <ellipse cx="94" cy="204" rx="14" ry="7.5" fill="#f299ae" stroke="#151d2b" stroke-width="3.6"/>
      <ellipse cx="140" cy="204" rx="14" ry="7.5" fill="#f299ae" stroke="#151d2b" stroke-width="3.6"/>

      <!-- Тело: распахнутый белый лабораторный халат поверх бирюзовой футболки -->
      <g class="rat-body">
        <!-- Тёмные штаны и ремень внизу -->
        <path d="M 90 176 L 146 176 L 144 202 L 92 202 Z" fill="#4f3e2c" stroke="#151d2b" stroke-width="3.5"/>
        <rect x="90" y="170" width="56" height="9" fill="#25201c" stroke="#151d2b" stroke-width="3"/>
        <rect x="111" y="169" width="14" height="11" rx="2" fill="#ffd23f" stroke="#151d2b" stroke-width="2.6"/>

        <!-- Бирюзовая футболка Рика -->
        <path d="M 91 122 L 145 122 L 147 172 L 89 172 Z" fill="#9de8ee" stroke="#151d2b" stroke-width="3.6"/>

        <!-- Левая и правая полы распахнутого халата (динамично развеваются!) -->
        <path d="M 88 119 L 70 128 L 56 196 L 94 202 L 96 125 Z"
          fill="#ffffff" stroke="#151d2b" stroke-width="4" stroke-linejoin="round"/>
        <path d="M 148 119 L 166 128 L 180 196 L 142 202 L 140 125 Z"
          fill="#ffffff" stroke="#151d2b" stroke-width="4" stroke-linejoin="round"/>
        <!-- Тени на халате -->
        <path d="M 156 128 L 166 128 L 180 196 L 154 200 Z" fill="#dde7f2"/>
        <!-- Поднятые дерзкие лацканы халата -->
        <path d="M 92 118 L 76 135 L 92 142 L 98 124 Z" fill="#f0f5fa" stroke="#151d2b" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M 144 118 L 160 135 L 144 142 L 138 124 Z" fill="#f0f5fa" stroke="#151d2b" stroke-width="3.2" stroke-linejoin="round"/>

        <!-- Карман с торчащим маркер-стилусом и пробиркой -->
        <g transform="translate(145, 152) rotate(4)">
          <rect x="6" y="-12" width="6" height="15" rx="2" fill="#52ed68" stroke="#151d2b" stroke-width="2.2"/>
          <rect x="0" y="0" width="20" height="17" rx="3" fill="#ffffff" stroke="#151d2b" stroke-width="2.8"/>
        </g>

        <!-- Левый рукав + научно-фантастический портал-бластер -->
        <path d="M 78 128 Q 52 140 54 156 Q 64 162 78 152"
          fill="#ffffff" stroke="#151d2b" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="rat-gun" transform="translate(12, 114) rotate(-14)">
          <!-- Светящийся зелёный плазменный купол -->
          <path d="M 18 14 C 18 -2 38 -2 38 14 Z" fill="#5cff6a" stroke="#151d2b" stroke-width="3.2"/>
          <circle cx="25" cy="7" r="3" fill="#e6ffbe"/>
          <!-- Корпус бластера -->
          <rect x="6" y="13" width="44" height="18" rx="5" fill="#dde7f0" stroke="#151d2b" stroke-width="3.4"/>
          <rect x="1" y="16" width="8" height="12" rx="2" fill="#5cff6a" stroke="#151d2b" stroke-width="2.8"/>
          <!-- Рукоятка -->
          <path d="M 32 30 L 44 30 L 48 48 L 35 48 Z" fill="#60768f" stroke="#151d2b" stroke-width="3.2" stroke-linejoin="round"/>
          <!-- Индикатор -->
          <circle cx="38" cy="22" r="3.5" fill="#ff5454" stroke="#151d2b" stroke-width="1.8"/>
          <rect x="14" y="19" width="16" height="6" rx="2" fill="#23374d"/>
        </g>
        <circle cx="56" cy="155" r="8.5" fill="#f299ae" stroke="#151d2b" stroke-width="3.2"/>

        <!-- Правый рукав + трофейный кусок золотого сыра -->
        <path d="M 158 128 Q 180 140 176 156 Q 166 162 154 152"
          fill="#ffffff" stroke="#151d2b" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="rat-cheese" transform="translate(168, 128) rotate(12)">
          <polygon points="4,28 42,18 24,2" fill="#ffe678" stroke="#151d2b" stroke-width="3.2" stroke-linejoin="round"/>
          <polygon points="4,28 42,18 42,35 4,44" fill="#ffc933" stroke="#151d2b" stroke-width="3.2" stroke-linejoin="round"/>
          <circle cx="16" cy="34" r="4" fill="#d48c17"/>
          <circle cx="29" cy="31" r="3.2" fill="#d48c17"/>
          <circle cx="23" cy="18" r="2.6" fill="#e6a222"/>
        </g>
        <circle cx="172" cy="155" r="8.5" fill="#f299ae" stroke="#151d2b" stroke-width="3.2"/>
      </g>

      <!-- Голова безумного крыса-гения -->
      <g class="rat-head">
        <!-- Растрёпанная колючая голубая шевелюра (фирменный силуэт безумного учёного!) -->
        <path class="rat-hair" d="
          M 72 64
          L 46 50 L 72 44
          L 54 20 L 86 30
          L 86 6 L 108 26
          L 124 4 L 134 28
          L 164 12 L 154 38
          L 188 32 L 166 56
          L 190 68 L 162 76
          Z"
          fill="#96d6f0" stroke="#151d2b" stroke-width="4" stroke-linejoin="round"/>
        <!-- Внутренние блики шевелюры -->
        <path d="M 88 22 L 108 32 L 122 16 L 132 33 L 154 24" fill="none" stroke="#cbf0ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>

        <!-- Уши: левое — боевое с характерной зазубриной! -->
        <path d="M 80 56 A 21 21 0 1 0 58 76 L 64 66 L 54 62 A 21 21 0 0 0 80 56 Z"
          fill="#f4efe6" stroke="#151d2b" stroke-width="3.8" stroke-linejoin="round"/>
        <circle cx="67" cy="60" r="11" fill="#f299ae"/>

        <circle cx="169" cy="59" r="21" fill="#f4efe6" stroke="#151d2b" stroke-width="3.8"/>
        <circle cx="167" cy="60" r="11.5" fill="#f299ae"/>

        <!-- Чуть более угловатая и дерзкая мордочка -->
        <path d="M 75 78 C 75 48, 161 48, 161 78 C 161 106, 142 124, 118 124 C 94 124, 75 106, 75 78 Z"
          fill="#f4efe6" stroke="#151d2b" stroke-width="4" stroke-linejoin="round"/>

        <!-- Устало-гениальные прищуренные глаза и мешки от бессонных ночей за чертежами -->
        <path d="M 88 94 Q 100 99 111 94" fill="none" stroke="#b5aa9c" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M 125 94 Q 136 99 148 94" fill="none" stroke="#b5aa9c" stroke-width="2.4" stroke-linecap="round"/>

        <g class="rat-eyes">
          <!-- Белки глаз -->
          <circle cx="100" cy="80" r="12.5" fill="#ffffff" stroke="#151d2b" stroke-width="3.4"/>
          <circle cx="136" cy="80" r="12.5" fill="#ffffff" stroke="#151d2b" stroke-width="3.4"/>
          <!-- Безумно-гениальные звёздочки-зрачки -->
          <path d="M 97 80 L 103 80 M 100 77 L 100 83 M 98 78 L 102 82 M 102 78 L 98 82"
            stroke="#151d2b" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M 133 80 L 139 80 M 136 77 L 136 83 M 134 78 L 138 82 M 138 78 L 134 82"
            stroke="#151d2b" stroke-width="2.4" stroke-linecap="round"/>
          <!-- Верхние прищуренные веки -->
          <path d="M 87 76 Q 100 73 113 77 L 112 67 L 88 67 Z" fill="#f4efe6"/>
          <path d="M 123 77 Q 136 73 149 76 L 148 67 L 124 67 Z" fill="#f4efe6"/>
          <path d="M 87 76 Q 100 74 113 77" fill="none" stroke="#151d2b" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M 123 77 Q 136 74 149 76" fill="none" stroke="#151d2b" stroke-width="3.2" stroke-linecap="round"/>
        </g>

        <!-- Фирменная голубая монобровь безумного учёного! -->
        <path d="M 84 67 Q 104 60 118 66 Q 132 60 152 67"
          fill="none" stroke="#151d2b" stroke-width="9.5" stroke-linecap="round"/>
        <path d="M 85 67 Q 104 60 118 66 Q 132 60 151 67"
          fill="none" stroke="#96d6f0" stroke-width="5" stroke-linecap="round"/>

        <!-- Розовый нос -->
        <ellipse cx="118" cy="96" rx="7.2" ry="5" fill="#f27d9b" stroke="#151d2b" stroke-width="2.8"/>
        <ellipse cx="116" cy="94.5" rx="2.2" ry="1.2" fill="#ffd2df"/>

        <!-- Дерзкая кривая ухмылка с клычком и каплей зелёного эликсира -->
        <path d="M 103 108 Q 118 113 135 104" fill="none" stroke="#151d2b" stroke-width="3.2" stroke-linecap="round"/>
        <polygon points="127,108 132,106 131,113" fill="#ffffff" stroke="#151d2b" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M 107 110 C 104 115 109 119 112 115 C 113 113 111 110 107 110 Z" fill="#6cff87" stroke="#151d2b" stroke-width="1.6"/>

        <!-- Щетинистые подвижные усы -->
        <g class="rat-whiskers-l">
          <path d="M 89 96 Q 64 90 45 93" fill="none" stroke="#151d2b" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M 90 101 Q 64 102 44 109" fill="none" stroke="#151d2b" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M 92 106 Q 71 112 54 121" fill="none" stroke="#151d2b" stroke-width="2.2" stroke-linecap="round"/>
        </g>
        <g class="rat-whiskers-r">
          <path d="M 147 96 Q 172 90 191 93" fill="none" stroke="#151d2b" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M 146 101 Q 172 102 192 109" fill="none" stroke="#151d2b" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M 144 106 Q 165 112 182 121" fill="none" stroke="#151d2b" stroke-width="2.2" stroke-linecap="round"/>
        </g>
      </g>
    </svg>
  `;
  return wrap;
}

/** Дерзкая реплика крысы-учёного в зависимости от выбранного космического стенда. */
function ratPhraseFor(entry: MazeEntry | undefined): string {
  if (!entry) return 'Закидывай схему — проверим, кто тут гений!';
  if (!entry.maze) return 'Чертёж битый! Тащи нормальную карту отсека!';
  const diff = entry.maze.difficulty.toLowerCase();
  if (diff.includes('лёгк') || diff.includes('легк')) return 'Шлюз-01? Пф, пятиминутное приключение! Заходим и выходим — за сыром!';
  if (diff.includes('средн')) return 'Кольца на орбите? Ха! Через мои трубы срежем пол-корабля!';
  if (diff.includes('сложн')) return 'Звездолёт «Гамма»! Врубай мозги — сыр сам себя не украдёт!';
  return 'Картон, наука и космический сыр — идеальный план!';
}

function difficultyClass(diff: string): string {
  const d = diff.toLowerCase();
  if (d.includes('лёгк') || d.includes('легк')) return 'diff-easy';
  if (d.includes('средн')) return 'diff-mid';
  if (d.includes('сложн')) return 'diff-hard';
  return 'diff-custom';
}

export class MainMenu {
  readonly root: HTMLDivElement;
  private readonly entries: MazeEntry[];
  private readonly controller = new AbortController();
  private selected = 0;
  private readonly list = el('div', { className: 'maze-list' });
  private readonly details = el('div', { className: 'details' });
  private readonly speech = el('div', { className: 'rat-speech' });
  private readonly startButton: HTMLButtonElement;
  private readonly onStart: (maze: Maze) => void;

  constructor(entries: MazeEntry[], onStart: (maze: Maze) => void) {
    this.entries = [...entries];
    this.onStart = onStart;
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = '.txt,text/plain';
    fileInput.className = 'hidden';
    fileInput.addEventListener('change', () => {
      if (fileInput.files?.length) void this.addFiles([...fileInput.files]);
      fileInput.value = '';
    });

    const hero = el('div', { className: 'menu-hero' },
      el('div', { className: 'rat-mascot' }, buildRatMascotSvg()),
      el('div', { className: 'hero-title' },
        el('div', { className: 'hero-badge', text: 'КОСМО-ЛАБОРАТОРИЯ · БОРТ C-137' }),
        el('h1', { text: 'RatLab' }),
        el('p', { className: 'subtitle', text: 'Космический картонный лабиринт — испытание для гениальной крысы' }),
        this.speech,
      ),
    );

    this.startButton = el('button', { className: 'start', text: 'Погнали за сыром!', onClick: () => this.start() });
    this.root = el('div', { className: 'menu' },
      buildSpaceBackdropSvg(),
      hero,
      el('div', { className: 'menu-body' }, this.list, this.details),
      el('div', { className: 'menu-buttons' },
        el('button', { className: 'secondary', text: 'Открыть файл…', onClick: () => fileInput.click() }),
        this.startButton),
      el('p', { className: 'footnote', text: 'Свой стенд — текстовый файл в формате YZL: откройте его кнопкой или перетащите в окно.' }),
      fileInput,
    );
    this.setupDragAndDrop();
    window.addEventListener('keydown', (e) => this.onKey(e), { signal: this.controller.signal });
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
    if (maze) this.onStart(maze);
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
        const title = el('span', { className: 'maze-item-title', text: entry.maze.name });
        b.append(title);
        if (entry.maze.difficulty) {
          b.append(el('span', {
            className: `diff-pill ${difficultyClass(entry.maze.difficulty)}`,
            text: entry.maze.difficulty,
          }));
        }
      } else {
        b.textContent = `${entry.fileName} — ошибка`;
        b.classList.add('broken');
      }
      if (i === this.selected) b.classList.add('selected');
      return b;
    }));
    const entry = this.entries[this.selected];
    this.speech.textContent = ratPhraseFor(entry);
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

/** Схема картинкой: по пикселю на клетку, цвета картона, лабораторного стола и сырного шлюза. */
function preview(maze: Maze): HTMLCanvasElement {
  const canvas = el('canvas', { className: 'preview' });
  canvas.width = maze.width;
  canvas.height = maze.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(maze.width, maze.height);
  maze.grid.forEach((row, r) => [...row].forEach((ch, c) => {
    const [R, G, B] = ch === HEDGE ? [184, 134, 78]
      : ch === START ? [238, 102, 74]
        : ch === EXIT ? [255, 212, 64]
          : [228, 234, 240];
    const i = 4 * (r * maze.width + c);
    img.data.set([R, G, B, 255], i);
  }));
  ctx.putImageData(img, 0, 0);
  const scale = Math.max(1, Math.floor(Math.min(440 / maze.width, 230 / maze.height)));
  canvas.style.width = `${maze.width * scale}px`;
  canvas.style.height = `${maze.height * scale}px`;
  return canvas;
}
