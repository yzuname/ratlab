// Раздвижные двери с кодовым замком (пример на умножение): общая логика замка
// для шлюза-выхода и дверец труб, а также двери на выходах лабиринта.

import { createTaskDeck, type MathTask, type TaskSource } from './hints.ts';
import type { Cell, Maze } from './maze.ts';

export type DoorState = 'locked' | 'opening' | 'open';
export type DoorFeedback = 'none' | 'wrong' | 'correct';

export const DOOR_OPEN_DURATION = 1.05;       // время раздвижения створок (сек)
export const DOOR_INTERACT_RADIUS = 2.5;      // дистанция до двери, с которой включается ввод ответа
const DOOR_PASSABLE_PROGRESS = 0.85;   // доля открытия, после которой крыса проходит
const MAX_INPUT_DIGITS = 3;

/** Центр проёма двери в мировых координатах и нормаль навстречу подходящему игроку. */
export interface DoorFace {
  x: number;
  z: number;
  nx: number;
  nz: number;
}

export interface CodeLock {
  readonly task: MathTask;
  readonly face: DoorFace;
  state: DoorState;
  openProgress: number;
  input: string;
  feedback: DoorFeedback;
  feedbackTimer: number;
}

export const newLock = (task: MathTask, face: DoorFace): CodeLock =>
  ({ task, face, state: 'locked', openProgress: 0, input: '', feedback: 'none', feedbackTimer: 0 });

function clearWrong(door: CodeLock): void {
  if (door.feedback === 'wrong') {
    door.feedback = 'none';
    door.feedbackTimer = 0;
  }
}

/** Ввести одну цифру. При точном совпадении с ответом замок сразу отпирается. */
export function typeLockDigit(door: CodeLock, digit: string): 'typed' | 'unlocked' | 'ignored' {
  if (door.state !== 'locked' || !/^[0-9]$/.test(digit) || door.input.length >= MAX_INPUT_DIGITS) return 'ignored';
  clearWrong(door);
  door.input = door.input === '0' ? digit : door.input + digit;
  if (Number(door.input) !== door.task.answer) return 'typed';
  unlockLock(door);
  return 'unlocked';
}

export function backspaceLock(door: CodeLock): 'typed' | 'ignored' {
  if (door.state !== 'locked' || door.input.length === 0) return 'ignored';
  door.input = door.input.slice(0, -1);
  clearWrong(door);
  return 'typed';
}

/** Проверить ответ по Enter. При ошибке ввод очищается и включается индикация. */
export function submitLock(door: CodeLock): 'unlocked' | 'wrong' | 'empty' {
  if (door.state !== 'locked' || door.input.length === 0) return 'empty';
  if (Number(door.input) === door.task.answer) {
    unlockLock(door);
    return 'unlocked';
  }
  door.input = '';
  door.feedback = 'wrong';
  door.feedbackTimer = 1.2;
  return 'wrong';
}

export function unlockLock(door: CodeLock): void {
  if (door.state !== 'locked') return;
  door.state = 'opening';
  door.input = String(door.task.answer);
  door.feedback = 'correct';
  door.feedbackTimer = 1.6;
}

/** Продвинуть раздвижение створок и таймер сообщения. */
export function updateLock(door: CodeLock, dt: number): void {
  if (dt <= 0) return;
  if (door.state === 'opening') {
    door.openProgress = Math.min(1, door.openProgress + dt / DOOR_OPEN_DURATION);
    if (door.openProgress >= 1) door.state = 'open';
  }
  if (door.feedbackTimer > 0) {
    door.feedbackTimer = Math.max(0, door.feedbackTimer - dt);
    if (door.feedbackTimer === 0) door.feedback = 'none';
  }
}

export const isPassable = (door: CodeLock): boolean => door.openProgress >= DOOR_PASSABLE_PROGRESS;

/** Ближайшая запертая дверь в радиусе ввода ответа. */
export function lockedDoorNear<T extends CodeLock>(
  doors: readonly T[],
  x: number,
  z: number,
  radius = DOOR_INTERACT_RADIUS,
): T | undefined {
  let best: T | undefined;
  let bestDist = radius;
  for (const door of doors) {
    const d = Math.hypot(x - door.face.x, z - door.face.z);
    if (door.state === 'locked' && d <= bestDist) {
      bestDist = d;
      best = door;
    }
  }
  return best;
}

/** Дверь для панели на экране: запертая рядом или только что открытая. */
export function hudDoorNear<T extends CodeLock>(doors: readonly T[], x: number, z: number): T | undefined {
  return lockedDoorNear(doors, x, z) ?? doors.find((d) => d.feedback === 'correct' && d.feedbackTimer > 0);
}

/** Дверь шлюза в клетке выхода. */
export interface ExitDoor extends CodeLock {
  readonly kind: 'exit';
  readonly cell: Cell;
}

/** Центр внутренней грани проёма выхода и направление внутрь лабиринта. */
export function doorInnerFace(maze: Maze, exit: Cell, tileSize: number): DoorFace {
  const n = maze.inward(exit);
  return {
    x: (exit.col + 0.5 + n.col / 2) * tileSize,
    z: (exit.row + 0.5 + n.row / 2) * tileSize,
    nx: n.col,
    nz: n.row,
  };
}

export function createExitDoors(
  maze: Maze,
  rand: () => number,
  tileSize: number,
  nextTask: TaskSource = createTaskDeck(rand),
): ExitDoor[] {
  return maze.exits.map((exit) => ({
    kind: 'exit', cell: exit, ...newLock(nextTask(0), doorInnerFace(maze, exit, tileSize)),
  }));
}
