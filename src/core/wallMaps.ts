// Выбор мест на стенах для размещения карт лабиринта («Вы здесь» и выход).
// Чистая логика без зависимостей от Three.js и DOM.

import { chooseWall, findJunctions, findPlazas, startFacing } from './hints.ts';
import {
  DIRECTIONS, EXIT, Maze, addCells, cell, cellKey, negCell, sameCell, type Cell,
} from './maze.ts';

/** Точка размещения карты на стене: cell — клетка, откуда смотрят; facing — направление на стену. */
export interface WallMapSpot {
  cell: Cell;
  facing: Cell;
}

interface Candidate extends WallMapSpot {
  score: number;
}

/** Кратчайшие расстояния в шагах по проходимым клеткам от набора источников. */
function bfsDistances(maze: Maze, sources: readonly Cell[]): Map<string, number> {
  const dist = new Map<string, number>();
  const queue: Cell[] = [];
  for (const s of sources) {
    const k = cellKey(s);
    if (!dist.has(k) && maze.isWalkableCell(s)) {
      dist.set(k, 0);
      queue.push(s);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(cellKey(cur))! + 1;
    for (const dir of DIRECTIONS) {
      const next = addCells(cur, dir);
      const nk = cellKey(next);
      if (maze.isWalkableCell(next) && !dist.has(nk)) {
        dist.set(nk, d);
        queue.push(next);
      }
    }
  }
  return dist;
}

/** Сколько проходимых клеток ведёт прямо к стене (в обратную сторону от facing). */
function approachLength(maze: Maze, c: Cell, facing: Cell, cap = 6): number {
  const back = negCell(facing);
  let run = 0;
  let cur = addCells(c, back);
  while (run < cap && maze.isWalkableCell(cur)) {
    run++;
    cur = addCells(cur, back);
  }
  return run;
}

/** Собрать клетки и конкретные грани стен, уже занятые карточками-подсказками. */
function collectOccupiedByHints(maze: Maze): {
  occupiedWalls: Set<string>;
  junctionCells: Set<string>;
  plazaPostCells: Set<string>;
} {
  const occupiedWalls = new Set<string>();
  const junctionCells = new Set<string>();
  for (const j of findJunctions(maze)) {
    junctionCells.add(cellKey(j));
    const wall = chooseWall(maze, j);
    if (wall) occupiedWalls.add(`${cellKey(j)}:${cellKey(wall)}`);
  }

  const plazaPostCells = new Set<string>();
  for (const area of findPlazas(maze)) {
    const inArea = new Set(area.map(cellKey));
    let exitCount = 0;
    for (const p of area) {
      for (const d of DIRECTIONS) {
        const n = addCells(p, d);
        if (maze.isWalkableCell(n) && !inArea.has(cellKey(n))) exitCount++;
      }
    }
    if (exitCount < 2) continue;
    if (inArea.has(cellKey(maze.start))) {
      const ahead = addCells(maze.start, startFacing(maze));
      plazaPostCells.add(cellKey(inArea.has(cellKey(ahead)) ? ahead : maze.start));
    } else {
      const cx = area.reduce((s, c) => s + c.col, 0) / area.length;
      const cy = area.reduce((s, c) => s + c.row, 0) / area.length;
      const d2 = (c: Cell) => (c.col - cx) ** 2 + (c.row - cy) ** 2;
      const post = area.reduce((a, b) => (d2(b) < d2(a) ? b : a));
      plazaPostCells.add(cellKey(post));
    }
  }

  return { occupiedWalls, junctionCells, plazaPostCells };
}

/**
 * Выбирает несколько хорошо распределённых по лабиринту мест на стенах для карт отсека.
 * Карты не перекрывают карточки-подсказки, предпочитают стены в конце коридоров/на поворотах
 * и держатся на разумной дистанции друг от друга.
 */
export function findWallMaps(maze: Maze): WallMapSpot[] {
  const { occupiedWalls, junctionCells, plazaPostCells } = collectOccupiedByHints(maze);
  const initialDir = startFacing(maze);
  const candidates: Candidate[] = [];
  let walkableCount = 0;

  for (let row = 0; row < maze.height; row++) {
    for (let col = 0; col < maze.width; col++) {
      if (!maze.isWalkable(col, row)) continue;
      walkableCount++;
      if (maze.tile(col, row) === EXIT) continue;

      const c = cell(col, row);
      const ck = cellKey(c);
      const openCount = DIRECTIONS.filter((d) => maze.isWalkableCell(addCells(c, d))).length;
      const isJunction = junctionCells.has(ck);
      const isPlazaPost = plazaPostCells.has(ck);

      let best: Candidate | undefined;
      for (const dir of DIRECTIONS) {
        const wallCell = addCells(c, dir);
        if (!maze.isHedge(wallCell.col, wallCell.row)) continue;
        if (occupiedWalls.has(`${ck}:${cellKey(dir)}`)) continue;

        const run = approachLength(maze, c, dir);
        let score = 0;
        // Стена в конце коридора/поворота — крыса идёт прямо на карту.
        if (run >= 2) score += 22 + run * 2;
        else if (run === 1) score += 12;
        // Не тесниться рядом с карточками примеров и стойками полян.
        if (!isJunction) score += 16;
        if (!isPlazaPost) score += 10;
        // Лёгкий приоритет поворотам и коридорам (тупики тоже подходят).
        if (openCount === 2) score += 4;
        else if (openCount === 1) score += 2;
        // При равенстве — предпочтение стене по направлению стартового взгляда.
        if (sameCell(dir, initialDir)) score += 0.5;

        if (!best || score > best.score) {
          best = { cell: c, facing: dir, score };
        }
      }
      if (best) candidates.push(best);
    }
  }

  if (candidates.length === 0) return [];

  const targetCount = Math.max(1, Math.min(40, Math.round(walkableCount / 14)));
  const minSpacing = Math.max(4, Math.min(6, Math.round(Math.sqrt(walkableCount) * 0.22)));

  const picked: WallMapSpot[] = [];
  const pickedKeys = new Set<string>();
  const pick = (cand: Candidate) => {
    picked.push({ cell: cand.cell, facing: cand.facing });
    pickedKeys.add(cellKey(cand.cell));
  };

  // Первая карта — неподалёку от старта, чтобы игрок сразу познакомился с настенной картой.
  const distFromStart = bfsDistances(maze, [maze.start]);
  const nearLimit = Math.min(9, Math.max(5, minSpacing));
  const nearStart = candidates.filter((cand) => {
    const d = distFromStart.get(cellKey(cand.cell));
    return d !== undefined && d >= 1 && d <= nearLimit;
  });
  const firstPool = nearStart.length > 0
    ? nearStart
    : candidates.filter((cand) => sameCell(cand.cell, maze.start));
  const firstSource = firstPool.length > 0 ? firstPool : candidates;
  const first = firstSource.reduce((best, cand) => {
    const db = distFromStart.get(cellKey(best.cell)) ?? 999;
    const dc = distFromStart.get(cellKey(cand.cell)) ?? 999;
    const sb = best.score - db * 1.5;
    const sc = cand.score - dc * 1.5;
    return sc > sb ? cand : best;
  });
  pick(first);

  // Остальные карты расставляем равномерно по всему лабиринту с соблюдением минимальной дистанции.
  while (picked.length < targetCount) {
    const distToPicked = bfsDistances(maze, picked.map((p) => p.cell));
    let bestCand: Candidate | undefined;
    let bestMetric = -Infinity;

    for (const cand of candidates) {
      const ck = cellKey(cand.cell);
      if (pickedKeys.has(ck)) continue;
      const d = distToPicked.get(ck);
      if (d === undefined || d < minSpacing) continue;
      const metric = d * 2 + cand.score;
      if (metric > bestMetric) {
        bestMetric = metric;
        bestCand = cand;
      }
    }

    if (!bestCand) break;
    pick(bestCand);
  }

  return picked;
}
