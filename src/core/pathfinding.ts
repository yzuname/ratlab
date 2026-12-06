// Поиск в ширину (BFS) по сетке лабиринта: расстояния и кратчайший путь.

import { DIRECTIONS, cell, type Cell, type Maze } from './maze.ts';

/**
 * Поиск в ширину от набора стартовых клеток. Массивы плоские, индекс клетки — row * width + col:
 * dist — число шагов (-1 для недостижимых), parent — индекс клетки, из которой пришли (-1 у стартовых).
 */
function bfs(
  width: number,
  height: number,
  isWalkable: (col: number, row: number) => boolean,
  seeds: readonly Cell[],
): { dist: Int32Array; parent: Int32Array } {
  const dist = new Int32Array(width * height).fill(-1);
  const parent = new Int32Array(width * height).fill(-1);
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
    for (const d of DIRECTIONS) {
      const nc = c + d.col;
      const nr = r + d.row;
      if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
      const next = nr * width + nc;
      if (dist[next] === -1 && isWalkable(nc, nr)) {
        dist[next] = dist[cur] + 1;
        parent[next] = cur;
        queue[tail++] = next;
      }
    }
  }
  return { dist, parent };
}

export function bfsDistances(
  width: number,
  height: number,
  isWalkable: (col: number, row: number) => boolean,
  seeds: readonly Cell[],
): Int32Array {
  return bfs(width, height, isWalkable, seeds).dist;
}

/** Функция «сколько шагов от клетки до ближайшей из seeds»; Infinity, если пути нет. */
export function distanceFrom(maze: Maze, seeds: readonly Cell[]): (c: Cell) => number {
  const dist = bfsDistances(maze.width, maze.height, (c, r) => maze.isWalkable(c, r), seeds);
  return (c) => {
    const d = maze.inBounds(c.col, c.row) ? dist[c.row * maze.width + c.col] : -1;
    return d < 0 ? Infinity : d;
  };
}

export const distanceToExit = (maze: Maze): ((c: Cell) => number) => distanceFrom(maze, maze.exits);

/** Кратчайший путь от старта до ближайшего выхода (включая обе конечные точки), либо undefined. */
export function shortestPath(maze: Maze): Cell[] | undefined {
  const w = maze.width;
  const { dist, parent } = bfs(w, maze.height, (c, r) => maze.isWalkable(c, r), [maze.start]);
  let end = -1;
  for (const e of maze.exits) {
    const idx = e.row * w + e.col;
    if (dist[idx] >= 0 && (end < 0 || dist[idx] < dist[end])) end = idx;
  }
  if (end < 0) return undefined;
  const path: Cell[] = [];
  for (let idx = end; idx !== -1; idx = parent[idx]) path.push(cell(idx % w, Math.floor(idx / w)));
  return path.reverse();
}

/** Число шагов (клеток) от старта до ближайшего выхода или undefined, если пути нет. */
export function shortestPathLength(maze: Maze): number | undefined {
  const path = shortestPath(maze);
  return path ? path.length - 1 : undefined;
}
