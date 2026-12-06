// Генерация лабиринтов и запись в формат YZL v1.

import { EXIT, PATH, START, WALL, cell } from './maze.ts';
import { bfsDistances } from './pathfinding.ts';
import { seededRandom } from './random.ts';

const FILE_HEADER =
  '; ── Лабораторный лабиринт RatLab · формат YZL v1 ─────────────\n' +
  ';  #  картонная стенка          S  старт (начало испытания)\n' +
  ';     пробел или . — стол       E  шлюз-выход (в наружной стене)\n' +
  ';  Один символ схемы = клетка 20 x 20 см. Верх схемы — север.\n' +
  ';  Строки, начинающиеся с «;», — комментарии. Схема — между линиями ---\n';

/**
 * cols x rows «клеток» дорожки; в символах схема займёт (2*cols+1) x (2*rows+1).
 * loops — доля внутренних стенок, убираемых дополнительно (кольца);
 * plaza — открытая площадка N x N клеток в центре, старт на ней.
 * Выход ставится у края в самой дальней по маршруту от старта точке.
 */
export function generateMaze(cols: number, rows: number, seed: number, loops = 0, plaza = 0): string[] {
  if (cols < 2 || rows < 2) throw new Error('лабиринт должен быть хотя бы 2x2 клетки');
  const rand = seededRandom(seed);
  const W = 2 * cols + 1;
  const H = 2 * rows + 1;
  const g: string[][] = Array.from({ length: H }, () => Array<string>(W).fill(WALL));
  const C = (i: number) => 2 * i + 1;

  // 1. Идеальный лабиринт — поиск в глубину с возвратом.
  const start = { c: Math.floor(cols / 2), r: Math.floor(rows / 2) };
  const visited = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  const stack = [start];
  visited[start.r][start.c] = true;
  g[C(start.r)][C(start.c)] = PATH;
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  while (stack.length > 0) {
    const { c, r } = stack[stack.length - 1];
    const options = steps
      .map(([dc, dr]) => ({ nc: c + dc, nr: r + dr, dc, dr }))
      .filter(({ nc, nr }) => nc >= 0 && nr >= 0 && nc < cols && nr < rows && !visited[nr][nc]);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const o = options[Math.floor(rand() * options.length)];
    visited[o.nr][o.nc] = true;
    g[C(r) + o.dr][C(c) + o.dc] = PATH;
    g[C(o.nr)][C(o.nc)] = PATH;
    stack.push({ c: o.nc, r: o.nr });
  }

  // 2. Кольца.
  if (loops > 0) {
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (g[y][x] === WALL && x % 2 !== y % 2 && rand() < loops) g[y][x] = PATH;
      }
    }
  }

  // 3. Площадка в центре.
  if (plaza > 0) {
    const c0 = Math.floor((cols - plaza) / 2);
    const r0 = Math.floor((rows - plaza) / 2);
    for (let y = C(r0); y <= C(r0 + plaza - 1); y++) {
      for (let x = C(c0); x <= C(c0 + plaza - 1); x++) g[y][x] = PATH;
    }
  }

  const sx = C(start.c);
  const sy = C(start.r);
  g[sy][sx] = START;

  // 4. Выход — в самой дальней точке у края (общий BFS).
  const dist = bfsDistances(W, H, (x, y) => g[y][x] !== WALL, [cell(sx, sy)]);
  let best: { x: number; y: number; d: number } | undefined;
  for (let y = 1; y < H - 1; y += 2) {
    for (let x = 1; x < W - 1; x += 2) {
      const onEdge = x === 1 || y === 1 || x === W - 2 || y === H - 2;
      const d = dist[y * W + x];
      if (onEdge && d >= 0 && (!best || d > best.d)) best = { x, y, d };
    }
  }
  const { x: bx, y: by } = best!;
  if (by === 1) g[0][bx] = EXIT;
  else if (by === H - 2) g[H - 1][bx] = EXIT;
  else if (bx === 1) g[by][0] = EXIT;
  else g[by][W - 1] = EXIT;
  return g.map((row) => row.join(''));
}

export function formatMaze(grid: readonly string[], name: string, difficulty = '', description = ''): string {
  const lines = [FILE_HEADER, `name: ${name}`];
  if (difficulty) lines.push(`difficulty: ${difficulty}`);
  if (description) lines.push(`description: ${description}`);
  lines.push(`size: ${grid[0].length}x${grid.length}`, '---', ...grid, '---', '');
  return lines.join('\n');
}
