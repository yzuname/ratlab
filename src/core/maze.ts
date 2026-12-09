// Модель лабиринта: прямоугольная сетка символов. Никакой 3D-логики и DOM.

/** Клетка схемы: col — столбец, row — строка (0 — верх файла, север). */
export interface Cell {
  readonly col: number;
  readonly row: number;
}

export const cell = (col: number, row: number): Cell => ({ col, row });
export const addCells = (a: Cell, b: Cell): Cell => cell(a.col + b.col, a.row + b.row);
export const subCells = (a: Cell, b: Cell): Cell => cell(a.col - b.col, a.row - b.row);
export const negCell = (a: Cell): Cell => cell(-a.col, -a.row);
export const sameCell = (a: Cell, b: Cell): boolean => a.col === b.col && a.row === b.row;

/** Ключ для Map/Set: объекты сравниваются по ссылке, а строки — по значению. */
export const cellKey = (c: Cell): string => `${c.col},${c.row}`;

export const NORTH = cell(0, -1);
export const SOUTH = cell(0, 1);
export const EAST = cell(1, 0);
export const WEST = cell(-1, 0);
export const DIRECTIONS: readonly Cell[] = [NORTH, SOUTH, EAST, WEST];

export const WALL = '#';
export const PATH = ' ';
export const START = 'S';
export const EXIT = 'E';

export class Maze {
  readonly name: string;
  readonly grid: readonly string[];          // строки одинаковой длины из # ' ' S E
  readonly start: Cell;
  readonly exits: readonly Cell[];
  readonly meta: ReadonlyMap<string, string>;
  readonly source: string | undefined;       // имя файла, откуда загружен

  constructor(
    name: string,
    grid: string[],
    start: Cell,
    exits: Cell[],
    meta = new Map<string, string>(),
    source?: string,
  ) {
    this.name = name;
    this.grid = grid;
    this.start = start;
    this.exits = exits;
    this.meta = meta;
    this.source = source;
  }

  get width(): number { return this.grid[0].length; }
  get height(): number { return this.grid.length; }
  get difficulty(): string { return this.meta.get('difficulty') ?? ''; }
  get description(): string { return this.meta.get('description') ?? ''; }
  get speech(): string { return this.meta.get('speech') ?? ''; }

  inBounds(col: number, row: number): boolean {
    return col >= 0 && row >= 0 && col < this.width && row < this.height;
  }

  /** Символ клетки или '' за пределами схемы. */
  tile(col: number, row: number): string {
    return this.inBounds(col, row) ? this.grid[row][col] : '';
  }

  /** За пределами схемы стен нет — там открытый стол. */
  isWall(col: number, row: number): boolean {
    return this.tile(col, row) === WALL;
  }

  isWalkable(col: number, row: number): boolean {
    return this.inBounds(col, row) && this.grid[row][col] !== WALL;
  }

  isWalkableCell(c: Cell): boolean {
    return this.isWalkable(c.col, c.row);
  }

  /** Направление от выхода (клетки в наружной стене) внутрь лабиринта. */
  inward(exit: Cell): Cell {
    if (exit.row === 0) return SOUTH;
    if (exit.row === this.height - 1) return NORTH;
    return exit.col === 0 ? EAST : WEST;
  }
}
