// Трубы ускоренного прохода вдоль длинных коридоров без развилок: дверца с кодовым замком
// на стене и пролёт по пластиковой трубе вперёд по кратчайшему маршруту.

import { isPassable, newLock, type CodeLock, type DoorFace, type ExitDoor } from './doors.ts';
import { createTaskDeck, findPlazas, hintWalls, wallKey, type TaskSource } from './hints.ts';
import { DIRECTIONS, EXIT, addCells, cellKey, sameCell, subCells, type Cell, type Maze } from './maze.ts';
import { shortestPath } from './pathfinding.ts';
import type { WallMapSpot } from './wallMaps.ts';

const MIN_SEGMENT_LEN = 12;        // минимальная длина коридора без развилок для трубы
export const MIN_TUBE_SKIP = 10;          // минимальная экономия шагов
export const MIN_GAP_BETWEEN_TUBES = 10;  // минимум шагов пешком между выходом одной трубы и входом следующей
const MAX_TUBES = 5;               // максимум труб на один лабиринт
const TUBE_ENTER_RADIUS = 0.95;    // дистанция до открытого входа, с которой начинается пролёт

const MIN_CELLS_APART = 3;                // вход и выход разных труб не ставятся вплотную по сетке

export interface TubeSpec {
  readonly entryCell: Cell;
  readonly facing: Cell;        // направление от entryCell на стену со входом в трубу
  readonly targetCell: Cell;    // куда выносит труба (впереди по кратчайшему маршруту)
  readonly targetFacing: Cell;  // куда смотрит крыса после выхода из трубы
  readonly skipSteps: number;   // сколько шагов маршрута экономит труба
}

export interface TubeDoor extends CodeLock, TubeSpec {
  readonly kind: 'tube';
}

export type Door = ExitDoor | TubeDoor;

/** Центр входа в трубу на стене и нормаль внутрь коридора. */
function tubeWallFace(spec: TubeSpec, tileSize: number): DoorFace {
  return {
    x: (spec.entryCell.col + 0.5 + spec.facing.col / 2) * tileSize,
    z: (spec.entryCell.row + 0.5 + spec.facing.row / 2) * tileSize,
    nx: -spec.facing.col,
    nz: -spec.facing.row,
  };
}

interface Segment {
  start: number;
  end: number;
}

const near = (a: Cell, b: Cell): boolean => Math.hypot(a.col - b.col, a.row - b.row) < MIN_CELLS_APART;

/** Участки кратчайшего пути (индексы клеток) без развилок и ангаров, с отступом от старта. */
function corridorSegments(maze: Maze, path: readonly Cell[]): Segment[] {
  const plazaCells = new Set(findPlazas(maze).flat().map(cellKey));
  const isCorridor = (c: Cell) =>
    DIRECTIONS.filter((d) => maze.isWalkableCell(addCells(c, d))).length <= 2
    && !plazaCells.has(cellKey(c))
    && maze.tile(c.col, c.row) !== EXIT;

  const segments: Segment[] = [];
  let start = -1;
  for (let i = 3; i < path.length; i++) {
    const inside = i < path.length - 1 && isCorridor(path[i]);
    if (inside && start < 0) start = i;
    if (!inside && start >= 0) {
      if (i - start >= MIN_SEGMENT_LEN) segments.push({ start, end: i - 1 });
      start = -1;
    }
  }
  return segments;
}

/** Очень длинные коридоры делятся на 2–3 участка с пешим интервалом между ними. */
function splitLong(segments: readonly Segment[]): Segment[] {
  const gap = MIN_GAP_BETWEEN_TUBES;
  const parts: Segment[] = [];
  for (const seg of segments) {
    const len = seg.end - seg.start + 1;
    const chunks = Math.min(3, Math.max(1, Math.floor((len + gap) / (26 + gap))));
    const usable = len - (chunks - 1) * gap;
    let cursor = seg.start;
    for (let k = 0; k < chunks; k++) {
      const chunkLen = Math.floor(usable / chunks) + (k < usable % chunks ? 1 : 0);
      if (chunkLen >= MIN_SEGMENT_LEN) parts.push({ start: cursor, end: cursor + chunkLen - 1 });
      cursor += chunkLen + gap;
    }
  }
  return parts;
}

/**
 * Места для труб. wallMaps — уже выбранные места настенных карт: рядом с ними вход не ставится.
 * После выхода из одной трубы до входа в следующую всегда есть пеший участок.
 */
export function findTubes(maze: Maze, wallMaps: readonly WallMapSpot[]): TubeSpec[] {
  const path = shortestPath(maze);
  if (!path || path.length < MIN_SEGMENT_LEN + 4) return [];

  const occupiedWalls = hintWalls(maze);
  const wallMapCells = new Set(wallMaps.map((s) => cellKey(s.cell)));

  // Самые длинные участки (до MAX_TUBES), по ходу маршрута.
  const selected = splitLong(corridorSegments(maze, path))
    .sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start)
    .slice(0, MAX_TUBES)
    .sort((a, b) => a.start - b.start);

  const specs: TubeSpec[] = [];
  let lastTargetIdx = -MIN_GAP_BETWEEN_TUBES;

  for (const seg of selected) {
    const minStart = Math.max(seg.start, lastTargetIdx + MIN_GAP_BETWEEN_TUBES);
    const maxEntry = Math.min(minStart + 5, seg.end - MIN_TUBE_SKIP);

    // Вход — ближе к началу участка, лучше на стене прямо по ходу движения.
    let entryIdx = -1;
    let facing: Cell | undefined;
    let bestScore = -Infinity;
    for (let i = minStart; i <= maxEntry; i++) {
      const c = path[i];
      if (wallMapCells.has(cellKey(c)) || specs.some((s) => near(c, s.targetCell))) continue;
      const travelDir = subCells(c, path[i - 1]);
      for (const dir of DIRECTIONS) {
        if (!maze.isWall(c.col + dir.col, c.row + dir.row) || occupiedWalls.has(wallKey(c, dir))) continue;
        const score = (sameCell(dir, travelDir) ? 20 : 8) - (i - minStart) * 2;
        if (score > bestScore) {
          bestScore = score;
          entryIdx = i;
          facing = dir;
        }
      }
    }
    if (!facing) continue;

    // Выход — ближе к концу участка, но не вплотную ко входам труб.
    const entryCell = path[entryIdx];
    const entries = [...specs.map((s) => s.entryCell), entryCell];
    let targetIdx = Math.min(seg.end, path.length - 2);
    while (targetIdx - entryIdx >= MIN_TUBE_SKIP && entries.some((e) => near(path[targetIdx], e))) targetIdx--;
    const skipSteps = targetIdx - entryIdx;
    if (skipSteps < MIN_TUBE_SKIP) continue;

    const targetCell = path[targetIdx];
    specs.push({ entryCell, facing, targetCell, targetFacing: subCells(path[targetIdx + 1], targetCell), skipSteps });
    lastTargetIdx = targetIdx;
  }
  return specs;
}

export function createTubeDoors(
  maze: Maze,
  wallMaps: readonly WallMapSpot[],
  rand: () => number,
  tileSize: number,
  nextTask: TaskSource = createTaskDeck(rand),
): TubeDoor[] {
  return findTubes(maze, wallMaps).map((spec) => ({
    kind: 'tube', ...spec, ...newLock(nextTask(0), tubeWallFace(spec, tileSize)),
  }));
}

/** Открытая труба, во вход которой вбежал игрок. */
export function enteredTube(doors: readonly TubeDoor[], x: number, z: number): TubeDoor | undefined {
  return doors.find((d) => isPassable(d) && Math.hypot(x - d.face.x, z - d.face.z) <= TUBE_ENTER_RADIUS);
}
