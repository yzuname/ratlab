// Общая логика кодового замка на таблицу умножения для раздвижных дверей (выход и порталы).
// Чистая логика без зависимостей от Three.js и DOM.

import type { MathTask } from './hints.ts';

export type DoorState = 'locked' | 'opening' | 'open';
export type DoorFeedback = 'none' | 'wrong' | 'correct';
export type DoorKind = 'exit' | 'portal';

export const DOOR_OPEN_DURATION = 1.05;     // время плавного раздвижения створок (сек)
export const DOOR_INTERACT_RADIUS = 2.5;    // дистанция до двери для активации ввода ответа
export const MAX_INPUT_DIGITS = 3;

export interface CodeLockDoor {
  readonly kind: DoorKind;
  readonly task: MathTask;
  readonly skipSteps?: number;
  state: DoorState;
  openProgress: number;
  input: string;
  feedback: DoorFeedback;
  feedbackTimer: number;
}

/** Ввести одну цифру в поле ответа двери. При точном совпадении сразу отпирает замок. */
export function typeLockDigit(door: CodeLockDoor, digit: string): 'typed' | 'unlocked' | 'ignored' {
  if (door.state !== 'locked') return 'ignored';
  if (!/^[0-9]$/.test(digit)) return 'ignored';
  if (door.input.length >= MAX_INPUT_DIGITS) return 'ignored';
  if (door.feedback === 'wrong') {
    door.feedback = 'none';
    door.feedbackTimer = 0;
  }
  if (door.input === '0') door.input = digit;
  else door.input += digit;

  if (Number(door.input) === door.task.answer) {
    unlockLock(door);
    return 'unlocked';
  }
  return 'typed';
}

/** Удалить последнюю введённую цифру. */
export function backspaceLock(door: CodeLockDoor): boolean {
  if (door.state !== 'locked' || door.input.length === 0) return false;
  door.input = door.input.slice(0, -1);
  if (door.feedback === 'wrong') {
    door.feedback = 'none';
    door.feedbackTimer = 0;
  }
  return true;
}

/** Проверить введённый ответ (по Enter). При ошибке очищает ввод и включает индикацию. */
export function submitLock(door: CodeLockDoor): 'unlocked' | 'wrong' | 'empty' {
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

/** Немедленно отпереть замок и запустить раздвижение створок. */
export function unlockLock(door: CodeLockDoor): void {
  if (door.state !== 'locked') return;
  door.state = 'opening';
  door.input = String(door.task.answer);
  door.feedback = 'correct';
  door.feedbackTimer = 1.6;
}

/** Продвинуть анимацию открытия створок и таймеры сообщений для одной двери. */
export function updateLock(door: CodeLockDoor, dt: number): void {
  if (dt <= 0) return;
  if (door.state === 'opening') {
    door.openProgress = Math.min(1, door.openProgress + dt / DOOR_OPEN_DURATION);
    if (door.openProgress >= 1) door.state = 'open';
  }
  if (door.feedbackTimer > 0) {
    door.feedbackTimer = Math.max(0, door.feedbackTimer - dt);
    if (door.feedbackTimer === 0 && door.feedback !== 'none') {
      door.feedback = 'none';
    }
  }
}
