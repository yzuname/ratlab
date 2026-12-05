// Туннели-трубы ускоренного прохода: раздвижные дверцы с таким же кодовым замком,
// как на выходе, ведущие по прозрачной пластиковой трубе вперёд по кратчайшему маршруту.
// Чистая логика без зависимостей от Three.js и DOM.

import {
  DOOR_INTERACT_RADIUS, backspaceLock, submitLock, typeLockDigit, unlockLock, updateLock,
  type CodeLockDoor,
} from './codeLock.ts';
import type { DoorFace } from './exitDoor.ts';
import { chooseWall, findJunctions, findPlazas, type TaskGenerator } from './hints.ts';
import {
  DIRECTIONS, EXIT, addCells, cellKey, sameCell, subCells, type Cell, type Maze,
} from './maze.ts';
import { shortestPath } from './pathfinding.ts';
import { findWallMaps } from './wallMaps.ts';

export const MIN_SEGMENT_LEN = 12;          // минимальная длина коридора без развилок для трубы
export const MIN_PORTAL_SKIP = 10;          // минимальная экономия шагов
export const MIN_GAP_BETWEEN_PORTALS = 10;  // минимум шагов пешком между выходом одной трубы и входом следующей
export const MAX_PORTAL_DOORS = 5;          // максимум труб на один лабиринт
export const PORTAL_READY_PROGRESS = 0.85;  // доля открытия дверцы, с которой можно вбежать в трубу
export const PORTAL_ENTER_RADIUS = 0.95;    // дистанция до открытого входа в трубу
export const PORTAL_COOLDOWN = 1.2;         // пауза после поездки по трубе (сек)

export interface PortalDoorSpec {
  readonly entryCell: Cell;
  readonly facing: Cell;        // направление от entryCell на стену, где вмонтирован вход в трубу
  readonly targetCell: Cell;    // куда выносит труба (впереди по кратчайшему маршруту)
  readonly targetFacing: Cell;  // куда смотрит крыса сразу после выхода из трубы
  readonly skipSteps: number;   // сколько шагов по маршруту экономит труба
}

export interface PortalDoorState extends CodeLockDoor, PortalDoorSpec {
  readonly kind: 'portal';
  readonly skipSteps: number;
}

/** Координаты центра входа в трубу на картонной стене и нормаль внутрь коридора. */
export function portalWallFace(spec: PortalDoorSpec, tileSize: number): DoorFace {
  const cx = (spec.entryCell.col + 0.5) * tileSize + spec.facing.col * (tileSize / 2);
  const cz = (spec.entryCell.row + 0.5) * tileSize + spec.facing.row * (tileSize / 2);
  return { x: cx, z: cz, nx: -spec.facing.col, nz: -spec.facing.row };
}

/**
 * Подбирает места для туннелей-труб вдоль длинных коридоров без развилок на кратчайшем пути.
 * Гарантирует пеший участок между выходом одной трубы и входом следующей, чтобы игрок
 * не попадал из одной трубы сразу в другую.
 */
export function findPortalDoors(maze: Maze): PortalDoorSpec[] {
  const path = shortestPath(maze);
  if (!path || path.length < MIN_SEGMENT_LEN + 4) return [];

  const plazaCells = new Set<string>();
  for (const area of findPlazas(maze)) {
    for (const c of area) plazaCells.add(cellKey(c));
  }

  const hintWalls = new Set<string>();
  for (const j of findJunctions(maze)) {
    const w = chooseWall(maze, j);
    if (w) hintWalls.add(`${cellKey(j)}:${cellKey(w)}`);
  }

  const wallMapCells = new Set<string>(findWallMaps(maze).map((s) => cellKey(s.cell)));

  // Ищем максимальные участки кратчайшего пути без развилок и полян (отступаем от старта)
  const segments: { start: number; end: number }[] = [];
  let segStart = -1;
  for (let i = 3; i < path.length - 1; i++) {
    const c = path[i];
    const openCount = DIRECTIONS.filter((d) => maze.isWalkableCell(addCells(c, d))).length;
    const isCorridor = openCount <= 2 && !plazaCells.has(cellKey(c)) && maze.tile(c.col, c.row) !== EXIT;
    if (isCorridor && segStart < 0) {
      segStart = i;
    } else if (!isCorridor && segStart >= 0) {
      if (i - segStart >= MIN_SEGMENT_LEN) segments.push({ start: segStart, end: i - 1 });
      segStart = -1;
    }
  }
  if (segStart >= 0 && path.length - 1 - segStart >= MIN_SEGMENT_LEN) {
    segments.push({ start: segStart, end: path.length - 2 });
  }

  if (segments.length === 0) return [];

  // Очень длинные сплошные коридоры делим на 2–3 участка, оставляя пеший интервал между ними
  const subSegments: { start: number; end: number }[] = [];
  const gap = MIN_GAP_BETWEEN_PORTALS;
  for (const seg of segments) {
    const len = seg.end - seg.start + 1;
    const maxBySpace = Math.floor((len + gap) / (26 + gap));
    const chunks = Math.min(3, Math.max(1, maxBySpace));
    const usable = len - (chunks - 1) * gap;
    let cursor = seg.start;
    for (let k = 0; k < chunks; k++) {
      const chunkLen = Math.floor(usable / chunks) + (k < usable % chunks ? 1 : 0);
      const s = cursor;
      const e = cursor + chunkLen - 1;
      if (e - s + 1 >= MIN_SEGMENT_LEN) subSegments.push({ start: s, end: e });
      cursor = e + 1 + gap;
    }
  }

  // Берём самые длинные участки (до MAX_PORTAL_DOORS) и упорядочиваем по ходу маршрута
  const selected = subSegments
    .sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start)
    .slice(0, MAX_PORTAL_DOORS)
    .sort((a, b) => a.start - b.start);

  const usedCells = new Set<string>();
  const placedTargets: Cell[] = [];
  const placedEntries: Cell[] = [];
  const specs: PortalDoorSpec[] = [];
  let lastTargetIdx = -gap;

  for (const sub of selected) {
    // Гарантируем пеший участок >= MIN_GAP_BETWEEN_PORTALS шагов после выхода предыдущей трубы
    const minStart = Math.max(sub.start, lastTargetIdx + gap);
    if (sub.end - minStart < MIN_PORTAL_SKIP) continue;

    const maxEntry = Math.min(minStart + 5, sub.end - MIN_PORTAL_SKIP);
    let bestEntry = -1;
    let bestFacing: Cell | undefined;
    let bestScore = -Infinity;

    for (let i = minStart; i <= maxEntry; i++) {
      const c = path[i];
      const ck = cellKey(c);
      if (wallMapCells.has(ck) || usedCells.has(ck)) continue;
      // Не ставим вход новой трубы вплотную по сетке к точке выхода предыдущей
      const tooCloseToTarget = placedTargets.some((t) => Math.hypot(c.col - t.col, c.row - t.row) < 3.0);
      if (tooCloseToTarget) continue;

      const travelDir = subCells(c, path[i - 1]);
      for (const dir of DIRECTIONS) {
        const wallCell = addCells(c, dir);
        if (!maze.isHedge(wallCell.col, wallCell.row)) continue;
        if (hintWalls.has(`${ck}:${cellKey(dir)}`)) continue;

        let score = -(i - minStart) * 2;
        if (sameCell(dir, travelDir)) score += 20;
        else score += 8;

        if (score > bestScore) {
          bestScore = score;
          bestEntry = i;
          bestFacing = dir;
        }
      }
    }

    if (bestEntry < 0 || !bestFacing) continue;

    const entryCell = path[bestEntry];
    const allEntries = [...placedEntries, entryCell];

    // Точка прибытия — ближе к концу коридора, не на самом выходе и не вплотную ко входам труб
    let targetIdx = Math.min(sub.end, path.length - 2);
    const targetConflict = (idx: number): boolean => {
      const c = path[idx];
      return usedCells.has(cellKey(c))
        || allEntries.some((e) => Math.hypot(c.col - e.col, c.row - e.row) < 3.0);
    };
    while (targetIdx - bestEntry >= MIN_PORTAL_SKIP && targetConflict(targetIdx)) {
      targetIdx--;
    }
    const skipSteps = targetIdx - bestEntry;
    if (skipSteps < MIN_PORTAL_SKIP) continue;

    const targetCell = path[targetIdx];
    const targetFacing = subCells(path[targetIdx + 1], targetCell);

    usedCells.add(cellKey(entryCell));
    usedCells.add(cellKey(targetCell));
    placedEntries.push(entryCell);
    placedTargets.push(targetCell);
    lastTargetIdx = targetIdx;
    specs.push({ entryCell, facing: bestFacing, targetCell, targetFacing, skipSteps });
  }

  return specs;
}

/** Управление дверцами труб ускоренного прохода и срабатыванием поездки по трубе. */
export class PortalDoorManager {
  readonly doors: readonly PortalDoorState[];
  private readonly faces = new Map<PortalDoorState, DoorFace>();
  private teleportCooldown = 0;

  constructor(maze: Maze, tasks: TaskGenerator, rand: () => number, tileSize = 2) {
    const list: PortalDoorState[] = [];
    for (const spec of findPortalDoors(maze)) {
      const door: PortalDoorState = {
        kind: 'portal',
        ...spec,
        task: tasks.make(rand, 0),
        state: 'locked',
        openProgress: 0,
        input: '',
        feedback: 'none',
        feedbackTimer: 0,
      };
      list.push(door);
      this.faces.set(door, portalWallFace(spec, tileSize));
    }
    this.doors = list;
  }

  /** Ближайшая запертая дверца трубы в радиусе активации ввода ответа. */
  activeDoorNear(x: number, z: number, radius = DOOR_INTERACT_RADIUS): PortalDoorState | undefined {
    let best: PortalDoorState | undefined;
    let bestDist = radius;
    for (const door of this.doors) {
      if (door.state !== 'locked') continue;
      const face = this.faces.get(door)!;
      const d = Math.hypot(x - face.x, z - face.z);
      if (d <= bestDist) {
        bestDist = d;
        best = door;
      }
    }
    return best;
  }

  /** Дверца трубы для отображения на HUD (запертая рядом или только что открывшаяся). */
  hudDoorNear(x: number, z: number, radius = DOOR_INTERACT_RADIUS): PortalDoorState | undefined {
    const active = this.activeDoorNear(x, z, radius);
    if (active) return active;
    for (const door of this.doors) {
      if (door.feedback === 'correct' && door.feedbackTimer > 0) return door;
    }
    return undefined;
  }

  /** Проверяет, вбежал ли игрок в открытую трубу; при срабатывании включает паузу от повтора. */
  checkTeleport(x: number, z: number): PortalDoorState | undefined {
    if (this.teleportCooldown > 0) return undefined;
    for (const door of this.doors) {
      if (door.openProgress < PORTAL_READY_PROGRESS) continue;
      const face = this.faces.get(door)!;
      if (Math.hypot(x - face.x, z - face.z) <= PORTAL_ENTER_RADIUS) {
        this.teleportCooldown = PORTAL_COOLDOWN;
        return door;
      }
    }
    return undefined;
  }

  typeDigit(door: PortalDoorState, digit: string): 'typed' | 'unlocked' | 'ignored' {
    return typeLockDigit(door, digit);
  }

  backspace(door: PortalDoorState): boolean {
    return backspaceLock(door);
  }

  submit(door: PortalDoorState): 'unlocked' | 'wrong' | 'empty' {
    return submitLock(door);
  }

  unlock(door: PortalDoorState): void {
    unlockLock(door);
  }

  update(dt: number): void {
    if (dt <= 0) return;
    if (this.teleportCooldown > 0) {
      this.teleportCooldown = Math.max(0, this.teleportCooldown - dt);
    }
    for (const door of this.doors) updateLock(door, dt);
  }
}
