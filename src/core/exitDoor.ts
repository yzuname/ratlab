// Запертая раздвижная дверь-шлюз на выходе: пример на умножение, ввод ответа и открытие.
// Чистая логика без зависимостей от Three.js и DOM.

import {
  DOOR_INTERACT_RADIUS, DOOR_OPEN_DURATION, MAX_INPUT_DIGITS,
  backspaceLock, submitLock, typeLockDigit, unlockLock, updateLock,
  type CodeLockDoor, type DoorFeedback, type DoorState,
} from './codeLock.ts';
import type { TaskGenerator } from './hints.ts';
import { cellKey, type Cell, type Maze } from './maze.ts';

export { DOOR_INTERACT_RADIUS, DOOR_OPEN_DURATION, MAX_INPUT_DIGITS };
export type { DoorFeedback, DoorState };

export const DOOR_PASSABLE_PROGRESS = 0.85; // доля открытия, после которой крыса проходит

export interface ExitDoorState extends CodeLockDoor {
  readonly kind: 'exit';
  readonly cell: Cell;
}

export interface DoorFace {
  /** Центр внутренней грани проёма выхода в мировых координатах. */
  x: number;
  z: number;
  /** Нормаль внутрь лабиринта (навстречу подходящему игроку). */
  nx: number;
  nz: number;
}

/** Координаты внутренней грани проёма выхода и направление внутрь лабиринта. */
export function doorInnerFace(maze: Maze, exit: Cell, tileSize: number): DoorFace {
  const cx = (exit.col + 0.5) * tileSize;
  const cz = (exit.row + 0.5) * tileSize;
  const half = tileSize / 2;
  if (exit.row === 0) return { x: cx, z: cz + half, nx: 0, nz: 1 };
  if (exit.row === maze.height - 1) return { x: cx, z: cz - half, nx: 0, nz: -1 };
  if (exit.col === 0) return { x: cx + half, z: cz, nx: 1, nz: 0 };
  return { x: cx - half, z: cz, nx: -1, nz: 0 };
}

/** Управление запертыми дверями на всех выходах лабиринта. */
export class ExitDoorManager {
  readonly doors: readonly ExitDoorState[];
  private readonly byCell = new Map<string, ExitDoorState>();
  private readonly faces = new Map<ExitDoorState, DoorFace>();

  constructor(maze: Maze, tasks: TaskGenerator, rand: () => number, tileSize = 2) {
    const list: ExitDoorState[] = [];
    for (const exit of maze.exits) {
      const door: ExitDoorState = {
        kind: 'exit',
        cell: exit,
        task: tasks.make(rand, 0),
        state: 'locked',
        openProgress: 0,
        input: '',
        feedback: 'none',
        feedbackTimer: 0,
      };
      list.push(door);
      this.byCell.set(cellKey(exit), door);
      this.faces.set(door, doorInnerFace(maze, exit, tileSize));
    }
    this.doors = list;
  }

  /** Заблокирована ли клетка закрытой или ещё открывающейся дверью. */
  isCellBlocked(col: number, row: number): boolean {
    const door = this.byCell.get(`${col},${row}`);
    return door !== undefined && door.openProgress < DOOR_PASSABLE_PROGRESS;
  }

  /** Ближайшая запертая дверь в радиусе активации ввода (или undefined, если игрок далеко). */
  activeDoorNear(x: number, z: number, radius = DOOR_INTERACT_RADIUS): ExitDoorState | undefined {
    let best: ExitDoorState | undefined;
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

  /** Дверь, для которой нужно показать HUD: либо запертая рядом, либо только что открывшаяся. */
  hudDoorNear(x: number, z: number, radius = DOOR_INTERACT_RADIUS): ExitDoorState | undefined {
    const active = this.activeDoorNear(x, z, radius);
    if (active) return active;
    for (const door of this.doors) {
      if (door.feedback === 'correct' && door.feedbackTimer > 0) return door;
    }
    return undefined;
  }

  typeDigit(door: ExitDoorState, digit: string): 'typed' | 'unlocked' | 'ignored' {
    return typeLockDigit(door, digit);
  }

  backspace(door: ExitDoorState): boolean {
    return backspaceLock(door);
  }

  submit(door: ExitDoorState): 'unlocked' | 'wrong' | 'empty' {
    return submitLock(door);
  }

  unlock(door: ExitDoorState): void {
    unlockLock(door);
  }

  update(dt: number): void {
    for (const door of this.doors) updateLock(door, dt);
  }
}
