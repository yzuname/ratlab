// Общий поиск пути (BFS) по сетке лабиринта — используется парсером, генератором,
// системой подсказок и автопилотом.

import { DIRECTIONS, cell, cellKey, type Cell, type Maze } from './maze.ts';

/**
 * Поиск в ширину от набора стартовых клеток.
 * Возвращает плоский массив расстояний длиной width * height (-1 для недостижимых клеток).
 */
export function bfsDistances(
  width: number,
  height: number,
  isWalkable: (col: number, row: number) => boolean,
  seeds: readonly Cell[],
): Int32Array {
  const dist = new Int32Array(width * height).fill(-1);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  for (const s of seeds) {
    if (s.col < 0 || s.row < 0 || s.col >= width || s.row >= height) continue;
    const idx = s.row * width + s.col;
    if (dist[idx] === -1) {
      dist[idx] = 0;
      queue[tail++] = idx;
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const c = cur % width;
    const r = (cur - c) / width;
    const nextDist = dist[cur] + 1;
    for (const d of DIRECTIONS) {
      const nc = c + d.col;
      const nr = r + d.row;
      if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
      const nIdx = nr * width + nc;
      if (dist[nIdx] === -1 && isWalkable(nc, nr)) {
        dist[nIdx] = nextDist;
        queue[tail++] = nIdx;
      }
    }
  }
  return dist;
}

/** Расстояние (в клетках) от каждой достижимой клетки до ближайшего выхода. Ключ — cellKey. */
export function distanceToExit(maze: Maze): Map<string, number> {
  const w = maze.width;
  const h = maze.height;
  const grid = bfsDistances(w, h, (c, r) => maze.isWalkable(c, r), maze.exits);
  const map = new Map<string, number>();
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const d = grid[r * w + c];
      if (d >= 0) map.set(cellKey(cell(c, r)), d);
    }
  }
  return map;
}

/** Кратчайший путь от старта до ближайшего выхода (включая обе конечные точки), либо undefined. */
export function shortestPath(maze: Maze): Cell[] | undefined {
  const w = maze.width;
  const h = maze.height;
  const total = w * h;
  const exitFlags = new Uint8Array(total);
  for (const e of maze.exits) exitFlags[e.row * w + e.col] = 1;

  const parent = new Int32Array(total).fill(-1);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const startIdx = maze.start.row * w + maze.start.col;
  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  let found = -1;
  while (head < tail) {
    const cur = queue[head++];
    if (exitFlags[cur] === 1) {
      found = cur;
      break;
    }
    const c = cur % w;
    const r = (cur - c) / w;
    for (const d of DIRECTIONS) {
      const nc = c + d.col;
      const nr = r + d.row;
      if (nc < 0 || nr < 0 || nc >= w || nr >= h) continue;
      const nIdx = nr * w + nc;
      if (visited[nIdx] === 0 && maze.isWalkable(nc, nr)) {
        visited[nIdx] = 1;
        parent[nIdx] = cur;
        queue[tail++] = nIdx;
      }
    }
  }

  if (found === -1) return undefined;
  const path: Cell[] = [];
  for (let idx = found; idx !== -1; idx = parent[idx]) {
    const c = idx % w;
    const r = (idx - c) / w;
    path.push(cell(c, r));
  }
  path.reverse();
  return path;
}

/** Число шагов (клеток) от старта до ближайшего выхода или undefined, если пути нет. */
export function shortestPathLength(maze: Maze): number | undefined {
  const path = shortestPath(maze);
  return path ? path.length - 1 : undefined;
}
