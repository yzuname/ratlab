// Подсказки: листки с примерами на развилках и схемы полян. Стрелка, ведущая кратчайшим
// путём к выходу, подписана правильным ответом, остальные — неправильными.

import {
  DIRECTIONS, EAST, EXIT, Maze, NORTH, SOUTH, WEST, addCells, cell, cellKey, negCell, sameCell, subCells, type Cell,
} from './maze.ts';
import { distanceToExit } from './pathfinding.ts';

/** Задача на листке: текст вопроса, правильный ответ и неправильные варианты. */
export interface MathTask {
  question: string;
  answer: number;
  wrong: number[];
}

/** Источник задач. Сейчас — таблица умножения; другие виды подключаются через реестр. */
export interface TaskGenerator {
  readonly id: string;
  readonly label: string;
  make(rand: () => number, wrongCount: number): MathTask;
}

const shuffle = <T>(items: T[], rand: () => number): T[] => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

export const multiplicationTasks: TaskGenerator = {
  id: 'multiplication',
  label: 'Таблица умножения',
  make(rand, wrongCount) {
    const a = 2 + Math.floor(rand() * 8);
    const b = 2 + Math.floor(rand() * 8);
    const answer = a * b;
    // Правдоподобные ошибки: соседние строки/столбцы таблицы, промах на единицу, сумма вместо произведения.
    const candidates = [
      (a + 1) * b, (a - 1) * b, a * (b + 1), a * (b - 1),
      answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, a + b,
    ];
    const wrong = shuffle([...new Set(candidates.filter((v) => v > 0 && v !== answer))], rand);
    for (let extra = 3; wrong.length < wrongCount; extra++) {
      if (!wrong.includes(answer + extra)) wrong.push(answer + extra);
    }
    return { question: `${a} × ${b} = ?`, answer, wrong: wrong.slice(0, wrongCount) };
  },
};

/** Реестр доступных генераторов задач для листков-подсказок. */
export const TASK_GENERATORS: ReadonlyMap<string, TaskGenerator> = new Map([
  [multiplicationTasks.id, multiplicationTasks],
]);

export function getTaskGenerator(id?: string): TaskGenerator {
  return (id ? TASK_GENERATORS.get(id) : undefined) ?? multiplicationTasks;
}

/** Стрелка на листке: направление коридора (в координатах схемы) и подпись. */
export interface HintArrow {
  direction: Cell;
  label: number;
  correct: boolean;
}

/**
 * Листок на развилке. facing — куда смотрит читающий: в сторону изгороди, где листок висит.
 * На перекрёстке на 4 стороны стены нет — листок на столбике (onPost), читается лицом на север.
 */
export interface JunctionHint {
  cell: Cell;
  facing: Cell;
  onPost: boolean;
  task: MathTask;
  arrows: HintArrow[];
}

/** Выход с поляны: клетка поляны from, направление в коридор и подпись стрелки. */
export interface PlazaExit {
  from: Cell;
  direction: Cell;
  label: number;
  correct: boolean;
}

/** Листок-схема поляны на столбике в клетке post; here — где стоит читающий («вы здесь»). */
export interface PlazaHint {
  post: Cell;
  here: Cell;
  facing: Cell;
  area: Cell[];
  task: MathTask;
  exits: PlazaExit[];
}

const distOf = (dist: Map<string, number>, c: Cell) => dist.get(cellKey(c)) ?? Number.POSITIVE_INFINITY;

/** Развилки (3+ прохода) и старт (2+ прохода) — только в узких коридорах (по диагоналям изгородь). */
export function findJunctions(maze: Maze): Cell[] {
  const result: Cell[] = [];
  for (let r = 0; r < maze.height; r++) {
    for (let c = 0; c < maze.width; c++) {
      const here = cell(c, r);
      if (!maze.isWalkable(c, r) || maze.tile(c, r) === EXIT) continue;
      const open = DIRECTIONS.filter((d) => maze.isWalkableCell(addCells(here, d))).length;
      const needsChoice = open >= 3 || (sameCell(here, maze.start) && open >= 2);
      if (!needsChoice) continue;
      const narrow = [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([dc, dr]) => !maze.isWalkable(c + dc, r + dr));
      if (narrow) result.push(here);
    }
  }
  return result;
}

/** Изгородь для листка: лучше та, напротив которой открытый коридор. undefined — изгороди рядом нет. */
export function chooseWall(maze: Maze, c: Cell): Cell | undefined {
  const walls = DIRECTIONS.filter((d) => !maze.isWalkableCell(addCells(c, d)));
  return walls.find((w) => maze.isWalkableCell(subCells(c, w))) ?? walls[0];
}

export function createJunctionHints(maze: Maze, tasks: TaskGenerator, rand: () => number): JunctionHint[] {
  const dist = distanceToExit(maze);
  return findJunctions(maze).map((c) => {
    const dirs = DIRECTIONS.filter((d) => maze.isWalkableCell(addCells(c, d)));
    // Самый короткий путь к выходу; при равенстве — первое по порядку направление.
    const best = dirs.reduce((a, b) => (distOf(dist, addCells(c, b)) < distOf(dist, addCells(c, a)) ? b : a));
    const task = tasks.make(rand, dirs.length - 1);
    let w = 0;
    const arrows = dirs.map((d) => (d === best
      ? { direction: d, label: task.answer, correct: true }
      : { direction: d, label: task.wrong[w++], correct: false }));
    const wall = chooseWall(maze, c);
    return { cell: c, facing: wall ?? NORTH, onPost: wall === undefined, task, arrows };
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

/** Поляны — связные площадки из клеток, входящих хотя бы в один открытый квадрат 2x2. */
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

export function createPlazaHints(maze: Maze, tasks: TaskGenerator, rand: () => number): PlazaHint[] {
  const dist = distanceToExit(maze);
  const hints: PlazaHint[] = [];
  for (const area of findPlazas(maze)) {
    const inArea = new Set(area.map(cellKey));
    const exits: { from: Cell; dir: Cell }[] = [];
    for (const p of area) {
      for (const d of DIRECTIONS) {
        const n = addCells(p, d);
        if (maze.isWalkableCell(n) && !inArea.has(cellKey(n))) exits.push({ from: p, dir: d });
      }
    }
    if (exits.length < 2) continue;   // выбирать не из чего

    let here: Cell;
    let post: Cell;
    let facing: Cell;
    if (inArea.has(cellKey(maze.start))) {
      // Старт на поляне: столбик — прямо перед игроком, чтобы листок был виден сразу.
      facing = startFacing(maze);
      here = maze.start;
      const ahead = addCells(here, facing);
      post = inArea.has(cellKey(ahead)) ? ahead : here;
    } else {
      const cx = area.reduce((s, c) => s + c.col, 0) / area.length;
      const cy = area.reduce((s, c) => s + c.row, 0) / area.length;
      const d2 = (c: Cell) => (c.col - cx) ** 2 + (c.row - cy) ** 2;
      post = here = area.reduce((a, b) => (d2(b) < d2(a) ? b : a));
      facing = NORTH;
    }
    const best = exits.reduce((a, b) =>
      (distOf(dist, addCells(b.from, b.dir)) < distOf(dist, addCells(a.from, a.dir)) ? b : a));
    const task = tasks.make(rand, exits.length - 1);
    let w = 0;
    hints.push({
      post, here, facing, area, task,
      exits: exits.map((e) => (e === best
        ? { from: e.from, direction: e.dir, label: task.answer, correct: true }
        : { from: e.from, direction: e.dir, label: task.wrong[w++], correct: false })),
    });
  }
  return hints;
}

/** Направление по схеме → направление на листке для читающего, смотрящего на facing: x — вправо, y — вниз (назад). */
export function toScreen(facing: Cell, d: Cell): { x: number; y: number } {
  const right = cell(-facing.row, facing.col);
  return { x: d.col * right.col + d.row * right.row, y: -(d.col * facing.col + d.row * facing.row) };
}

export type Relative = 'left' | 'right' | 'back' | 'ahead';

/** Куда указывает направление dir для того, кто смотрит в сторону facing. */
export function toRelative(facing: Cell, dir: Cell): Relative {
  if (sameCell(dir, facing)) return 'ahead';
  if (sameCell(dir, negCell(facing))) return 'back';
  // В координатах схемы (x — вправо/восток, y — вниз/юг): налево от «смотрю на север» — запад.
  return sameCell(dir, cell(facing.row, -facing.col)) ? 'left' : 'right';
}

export { distanceToExit } from './pathfinding.ts';
