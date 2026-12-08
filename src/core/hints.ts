// Карточки-подсказки на развилках и в ангарах (открытых площадках). Стрелка, ведущая
// кратчайшим путём к выходу, подписана правильным ответом, остальные — неправильными.

import {
  DIRECTIONS, EAST, EXIT, Maze, NORTH, SOUTH, WEST, addCells, cell, cellKey, sameCell, subCells, type Cell,
} from './maze.ts';
import { distanceToExit } from './pathfinding.ts';

/** Доступные цифры для прицельной тренировки таблицы умножения. */
export const TRAINING_FACTORS = [2, 3, 4, 5, 6, 7, 8, 9] as const;
export type TrainingFactor = (typeof TRAINING_FACTORS)[number];

/** Разобрать цифру тренировки (2–9) из строки или числа; некорректное значение → undefined («Все»). */
export function parseTrainingFactor(raw: unknown): TrainingFactor | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  return TRAINING_FACTORS.includes(n as TrainingFactor) ? (n as TrainingFactor) : undefined;
}

/** Пример: выражение без знака равенства («7 × 8»), правильный ответ и неправильные варианты. */
export interface MathTask {
  expr: string;
  answer: number;
  wrong: number[];
}

/** Генератор очередного примера с wrongCount неправильными вариантами. */
export type TaskSource = (wrongCount: number) => MathTask;

const shuffle = <T>(items: T[], rand: () => number): T[] => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

/** Собрать MathTask для заданной пары множителей a и b. */
function taskFromPair(a: number, b: number, rand: () => number, wrongCount: number): MathTask {
  const answer = a * b;
  // Соседние строки и столбцы таблицы, промах на единицу, сумма вместо произведения.
  const candidates = [
    (a + 1) * b, (a - 1) * b, a * (b + 1), a * (b - 1),
    answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, a + b,
  ];
  const wrong = shuffle([...new Set(candidates.filter((v) => v > 0 && v !== answer))], rand);
  for (let extra = 3; wrong.length < wrongCount; extra++) {
    if (!wrong.includes(answer + extra)) wrong.push(answer + extra);
  }
  return { expr: `${a} × ${b}`, answer, wrong: wrong.slice(0, wrongCount) };
}

/** Пример из таблицы умножения и wrongCount правдоподобных неправильных ответов. factor фиксирует один из множителей. */
export function makeTask(rand: () => number, wrongCount: number, factor?: TrainingFactor): MathTask {
  let a: number;
  let b: number;
  if (factor === undefined) {
    a = 2 + Math.floor(rand() * 8);
    b = 2 + Math.floor(rand() * 8);
  } else {
    const other = 2 + Math.floor(rand() * 8);
    if (rand() < 0.5) {
      a = factor;
      b = other;
    } else {
      a = other;
      b = factor;
    }
  }
  return taskFromPair(a, b, rand, wrongCount);
}

const pairKey = (a: number, b: number): string => (a <= b ? `${a}×${b}` : `${b}×${a}`);

/**
 * Колода примеров без повторений (shuffle bag): выдаёт все уникальные пары таблицы по одному разу,
 * затем тасует заново без совпадения на стыке. В режиме factor — все 8 пар с выбранной цифрой,
 * в режиме «Все» — все 36 уникальных пар (2 ≤ a ≤ b ≤ 9) со случайным порядком множителей.
 */
export function createTaskDeck(rand: () => number, factor?: TrainingFactor): TaskSource {
  const pool: [number, number][] = [];
  if (factor !== undefined) {
    for (const other of TRAINING_FACTORS) pool.push([factor, other]);
  } else {
    for (let i = 0; i < TRAINING_FACTORS.length; i++) {
      for (let j = i; j < TRAINING_FACTORS.length; j++) {
        pool.push([TRAINING_FACTORS[i], TRAINING_FACTORS[j]]);
      }
    }
  }

  let bag: [number, number][] = [];
  let lastKey = '';

  return (wrongCount: number): MathTask => {
    if (bag.length === 0) {
      bag = shuffle([...pool], rand);
      const top = bag.length - 1;
      if (top > 0 && pairKey(bag[top][0], bag[top][1]) === lastKey) {
        [bag[top], bag[0]] = [bag[0], bag[top]];
      }
    }
    const [x, y] = bag.pop()!;
    lastKey = pairKey(x, y);
    const swap = x !== y && rand() < 0.5;
    return taskFromPair(swap ? y : x, swap ? x : y, rand, wrongCount);
  };
}

/** Проход: из клетки from в сторону direction. */
interface Way {
  from: Cell;
  direction: Cell;
}

/** Стрелка на карточке: проход и подпись-ответ. */
export interface HintArrow extends Way {
  label: number;
  correct: boolean;
}

/**
 * Карточка на развилке. facing — куда смотрит читающий: на стену, где карточка висит.
 * На перекрёстке на 4 стороны стены нет — карточка на стойке (onStand), читается лицом на север.
 */
export interface JunctionHint {
  cell: Cell;
  facing: Cell;
  onStand: boolean;
  task: MathTask;
  arrows: HintArrow[];
}

/** Карточка-план ангара на стойке в клетке stand; here — где стоит читающий («вы здесь»). */
export interface PlazaHint {
  stand: Cell;
  here: Cell;
  facing: Cell;
  area: Cell[];
  task: MathTask;
  arrows: HintArrow[];
}

/** Проход, ближайший к выходу, получает правильный ответ, остальные — неправильные. */
function labelWays(
  ways: Way[],
  dist: (c: Cell) => number,
  nextTask: TaskSource,
): { task: MathTask; arrows: HintArrow[] } {
  const ahead = (w: Way) => dist(addCells(w.from, w.direction));
  const best = ways.reduce((a, b) => (ahead(b) < ahead(a) ? b : a));
  const task = nextTask(ways.length - 1);
  let w = 0;
  const arrows = ways.map((way) => (way === best
    ? { ...way, label: task.answer, correct: true }
    : { ...way, label: task.wrong[w++], correct: false }));
  return { task, arrows };
}

const openDirections = (maze: Maze, c: Cell): Cell[] => DIRECTIONS.filter((d) => maze.isWalkableCell(addCells(c, d)));

/** Развилки (3+ прохода) и старт (2+ прохода) — только в узких коридорах (по диагоналям стены). */
export function findJunctions(maze: Maze): Cell[] {
  const result: Cell[] = [];
  for (let r = 0; r < maze.height; r++) {
    for (let c = 0; c < maze.width; c++) {
      const here = cell(c, r);
      if (!maze.isWalkable(c, r) || maze.tile(c, r) === EXIT) continue;
      const open = openDirections(maze, here).length;
      const needsChoice = open >= 3 || (sameCell(here, maze.start) && open >= 2);
      if (!needsChoice) continue;
      const narrow = [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([dc, dr]) => !maze.isWalkable(c + dc, r + dr));
      if (narrow) result.push(here);
    }
  }
  return result;
}

/** Стена для карточки: лучше та, напротив которой открытый коридор. undefined — стен рядом нет. */
export function chooseWall(maze: Maze, c: Cell): Cell | undefined {
  const walls = DIRECTIONS.filter((d) => !maze.isWalkableCell(addCells(c, d)));
  return walls.find((w) => maze.isWalkableCell(subCells(c, w))) ?? walls[0];
}

/** Ключ грани стены: клетка, откуда на неё смотрят, и направление взгляда. */
export const wallKey = (c: Cell, facing: Cell): string => `${cellKey(c)}:${cellKey(facing)}`;

/** Грани стен, занятые карточками развилок. */
export function hintWalls(maze: Maze): Set<string> {
  const keys = new Set<string>();
  for (const j of findJunctions(maze)) {
    const wall = chooseWall(maze, j);
    if (wall) keys.add(wallKey(j, wall));
  }
  return keys;
}

export function createJunctionHints(
  maze: Maze,
  rand: () => number,
  nextTask: TaskSource = createTaskDeck(rand),
): JunctionHint[] {
  const dist = distanceToExit(maze);
  return findJunctions(maze).map((c) => {
    const ways = openDirections(maze, c).map((direction) => ({ from: c, direction }));
    const wall = chooseWall(maze, c);
    return { cell: c, facing: wall ?? NORTH, onStand: wall === undefined, ...labelWays(ways, dist, nextTask) };
  });
}

/** Куда смотреть на старте: вдоль самого длинного открытого коридора. */
export function startFacing(maze: Maze): Cell {
  let best = -1;
  let facing = NORTH;
  for (const dir of [NORTH, EAST, SOUTH, WEST]) {
    let run = 0;
    for (let c = addCells(maze.start, dir); maze.isWalkableCell(c); c = addCells(c, dir)) run++;
    if (run > best) {
      best = run;
      facing = dir;
    }
  }
  return facing;
}

/** Ангары — связные площадки из клеток, входящих хотя бы в один открытый квадрат 2x2. */
export function findPlazas(maze: Maze): Cell[][] {
  const open = new Map<string, Cell>();
  for (let r = 0; r + 1 < maze.height; r++) {
    for (let c = 0; c + 1 < maze.width; c++) {
      if (maze.isWalkable(c, r) && maze.isWalkable(c + 1, r) && maze.isWalkable(c, r + 1) && maze.isWalkable(c + 1, r + 1)) {
        for (const p of [cell(c, r), cell(c + 1, r), cell(c, r + 1), cell(c + 1, r + 1)]) open.set(cellKey(p), p);
      }
    }
  }
  const ordered = [...open.values()].sort((a, b) => a.row - b.row || a.col - b.col);
  const seen = new Set<string>();
  const plazas: Cell[][] = [];
  for (const seed of ordered) {
    if (seen.has(cellKey(seed))) continue;
    seen.add(cellKey(seed));
    const area = [seed];
    for (let head = 0; head < area.length; head++) {
      for (const d of DIRECTIONS) {
        const n = addCells(area[head], d);
        if (open.has(cellKey(n)) && !seen.has(cellKey(n))) {
          seen.add(cellKey(n));
          area.push(n);
        }
      }
    }
    plazas.push(area.sort((a, b) => a.row - b.row || a.col - b.col));
  }
  return plazas;
}

/** Ангар, где есть из чего выбирать: проходы наружу и место стойки с карточкой. */
export interface PlazaStand {
  area: Cell[];
  ways: Way[];
  stand: Cell;
  here: Cell;
  facing: Cell;
}

export function findPlazaStands(maze: Maze): PlazaStand[] {
  const result: PlazaStand[] = [];
  for (const area of findPlazas(maze)) {
    const inArea = new Set(area.map(cellKey));
    const ways = area.flatMap((from) => DIRECTIONS
      .filter((d) => maze.isWalkableCell(addCells(from, d)) && !inArea.has(cellKey(addCells(from, d))))
      .map((direction) => ({ from, direction })));
    if (ways.length < 2) continue;

    if (inArea.has(cellKey(maze.start))) {
      // Старт в ангаре: стойка прямо перед игроком, чтобы карточка была видна сразу.
      const facing = startFacing(maze);
      const ahead = addCells(maze.start, facing);
      result.push({ area, ways, here: maze.start, stand: inArea.has(cellKey(ahead)) ? ahead : maze.start, facing });
    } else {
      const cx = area.reduce((s, c) => s + c.col, 0) / area.length;
      const cy = area.reduce((s, c) => s + c.row, 0) / area.length;
      const d2 = (c: Cell) => (c.col - cx) ** 2 + (c.row - cy) ** 2;
      const center = area.reduce((a, b) => (d2(b) < d2(a) ? b : a));
      result.push({ area, ways, here: center, stand: center, facing: NORTH });
    }
  }
  return result;
}

export function createPlazaHints(
  maze: Maze,
  rand: () => number,
  nextTask: TaskSource = createTaskDeck(rand),
): PlazaHint[] {
  const dist = distanceToExit(maze);
  return findPlazaStands(maze).map(({ ways, ...place }) => ({ ...place, ...labelWays(ways, dist, nextTask) }));
}

/** Направление по схеме → направление на карточке для читающего, смотрящего на facing: x — вправо, y — вниз (назад). */
export function toScreen(facing: Cell, d: Cell): { x: number; y: number } {
  const right = cell(-facing.row, facing.col);
  return { x: d.col * right.col + d.row * right.row, y: -(d.col * facing.col + d.row * facing.row) };
}
