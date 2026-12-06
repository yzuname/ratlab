// Выбор мест на стенах для карт лабиринта («Вы здесь» и выход).

import { findJunctions, findPlazaStands, hintWalls, startFacing, wallKey } from './hints.ts';
import { DIRECTIONS, EXIT, Maze, addCells, cell, cellKey, negCell, sameCell, type Cell } from './maze.ts';
import { distanceFrom } from './pathfinding.ts';

/** Место карты на стене: cell — клетка, откуда смотрят; facing — направление на стену. */
export interface WallMapSpot {
  cell: Cell;
  facing: Cell;
}

interface Candidate extends WallMapSpot {
  score: number;
}

/** Сколько проходимых клеток ведёт прямо к стене (в обратную сторону от facing). */
function approachLength(maze: Maze, c: Cell, facing: Cell, cap = 6): number {
  const back = negCell(facing);
  let run = 0;
  for (let cur = addCells(c, back); run < cap && maze.isWalkableCell(cur); cur = addCells(cur, back)) run++;
  return run;
}

/** Лучшая свободная стена у каждой проходимой клетки. */
function findCandidates(maze: Maze): { candidates: Candidate[]; walkableCount: number } {
  const occupied = hintWalls(maze);
  const junctions = new Set(findJunctions(maze).map(cellKey));
  const stands = new Set(findPlazaStands(maze).map((p) => cellKey(p.stand)));
  const startDir = startFacing(maze);
  const candidates: Candidate[] = [];
  let walkableCount = 0;

  for (let row = 0; row < maze.height; row++) {
    for (let col = 0; col < maze.width; col++) {
      if (!maze.isWalkable(col, row)) continue;
      walkableCount++;
      if (maze.tile(col, row) === EXIT) continue;

      const c = cell(col, row);
      const openCount = DIRECTIONS.filter((d) => maze.isWalkableCell(addCells(c, d))).length;
      let best: Candidate | undefined;
      for (const dir of DIRECTIONS) {
        if (!maze.isWall(col + dir.col, row + dir.row) || occupied.has(wallKey(c, dir))) continue;

        const run = approachLength(maze, c, dir);
        let score = 0;
        // Стена в конце коридора или на повороте — крыса идёт прямо на карту.
        if (run >= 2) score += 22 + run * 2;
        else if (run === 1) score += 12;
        // Не тесниться рядом с карточками примеров.
        if (!junctions.has(cellKey(c))) score += 16;
        if (!stands.has(cellKey(c))) score += 10;
        // Лёгкий приоритет поворотам и коридорам (тупики тоже подходят).
        if (openCount === 2) score += 4;
        else if (openCount === 1) score += 2;
        // При равенстве — стена по направлению стартового взгляда.
        if (sameCell(dir, startDir)) score += 0.5;

        if (!best || score > best.score) best = { cell: c, facing: dir, score };
      }
      if (best) candidates.push(best);
    }
  }
  return { candidates, walkableCount };
}

/**
 * Места для карт: не поверх карточек-подсказок, лучше в конце коридоров и на поворотах,
 * равномерно по лабиринту и на дистанции друг от друга.
 */
export function findWallMaps(maze: Maze): WallMapSpot[] {
  const { candidates, walkableCount } = findCandidates(maze);
  if (candidates.length === 0) return [];

  const targetCount = Math.max(1, Math.min(40, Math.round(walkableCount / 14)));
  const minSpacing = Math.max(4, Math.min(6, Math.round(Math.sqrt(walkableCount) * 0.22)));

  // Первая карта — неподалёку от старта, чтобы игрок сразу с ней познакомился.
  const fromStart = distanceFrom(maze, [maze.start]);
  const nearLimit = Math.min(9, Math.max(5, minSpacing));
  const nearStart = candidates.filter((cand) => fromStart(cand.cell) >= 1 && fromStart(cand.cell) <= nearLimit);
  const atStart = candidates.filter((cand) => sameCell(cand.cell, maze.start));
  const firstPool = nearStart.length > 0 ? nearStart : atStart.length > 0 ? atStart : candidates;
  const startScore = (cand: Candidate) => cand.score - Math.min(fromStart(cand.cell), 999) * 1.5;
  const picked = [firstPool.reduce((best, cand) => (startScore(cand) > startScore(best) ? cand : best))];

  // Остальные — как можно дальше от уже выбранных, но не ближе minSpacing.
  while (picked.length < targetCount) {
    const fromPicked = distanceFrom(maze, picked.map((p) => p.cell));
    let next: Candidate | undefined;
    let nextMetric = -Infinity;
    for (const cand of candidates) {
      const d = fromPicked(cand.cell);
      if (!Number.isFinite(d) || d < minSpacing) continue;
      const metric = d * 2 + cand.score;
      if (metric > nextMetric) {
        nextMetric = metric;
        next = cand;
      }
    }
    if (!next) break;
    picked.push(next);
  }

  return picked.map(({ cell: c, facing }) => ({ cell: c, facing }));
}
