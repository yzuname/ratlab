// Чтение формата YZL v1:
//
//   ; комментарий
//   name: Малый розарий
//   ---
//   #####
//   #S  E
//   #####
//   ---
//
// «#» — изгородь, пробел или «.» — гравий, «S» — старт, «E» — выход в наружной изгороди.

import { EXIT, HEDGE, Maze, PATH, START, cell, type Cell } from './maze.ts';
import { shortestPathLength } from './pathfinding.ts';

export const SEPARATOR = '---';

/** Ошибка в файле лабиринта; line — номер строки файла (с 1), если известен. */
export class MazeFormatError extends Error {
  readonly reason: string;
  readonly line: number | undefined;

  constructor(reason: string, line?: number) {
    super(line === undefined ? reason : `строка ${line}: ${reason}`);
    this.name = 'MazeFormatError';
    this.reason = reason;
    this.line = line;
  }
}

const isMazeChar = (ch: string) => ch === '#' || ch === ' ' || ch === '.' || ch === 'S' || ch === 'E';

export function parseMaze(text: string, defaultName = 'Без названия', source?: string): Maze {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const meta = new Map<string, string>();

  // --- заголовок
  let i = 0;
  for (; i < lines.length; i++) {
    const s = lines[i].trim();
    if (s === SEPARATOR) break;
    if (s === '' || s.startsWith(';')) continue;
    if (s.includes('#') && [...s].every(isMazeChar))
      throw new MazeFormatError('схема лабиринта должна начинаться после строки ---', i + 1);
    const colon = s.indexOf(':');
    if (colon < 0)
      throw new MazeFormatError('в заголовке ожидается «ключ: значение», комментарий «;» или разделитель ---', i + 1);
    meta.set(s.slice(0, colon).trim().toLowerCase(), s.slice(colon + 1).trim());
  }
  if (i >= lines.length) throw new MazeFormatError('не найдена строка --- перед схемой лабиринта');

  // --- схема
  const raw: { line: number; text: string }[] = [];
  for (i++; i < lines.length && lines[i].trim() !== SEPARATOR; i++) {
    raw.push({ line: i + 1, text: lines[i].trimEnd() });
  }
  while (raw.length > 0 && raw[raw.length - 1].text === '') raw.pop();
  if (raw.length === 0) throw new MazeFormatError('схема лабиринта пуста');

  const width = Math.max(...raw.map((r) => [...r.text].length));
  const height = raw.length;
  if (width < 3 || height < 3)
    throw new MazeFormatError(`схема слишком маленькая (${width}x${height}), нужно хотя бы 3x3`);

  const grid: string[] = [];
  const lineOfRow: number[] = [];
  for (const { line, text: rowText } of raw) {
    if (rowText === '') throw new MazeFormatError('пустая строка внутри схемы', line);
    if (rowText.includes('\t')) throw new MazeFormatError('символ табуляции в схеме — используйте пробелы', line);
    const chars = [...rowText];   // по символам, а не по UTF-16 единицам
    chars.forEach((ch, col) => {
      if (!isMazeChar(ch))
        throw new MazeFormatError(`неизвестный символ «${ch}» в позиции ${col + 1} (допустимы # пробел . S E)`, line);
    });
    grid.push(chars.map((ch) => (ch === '.' ? PATH : ch)).join('').padEnd(width, HEDGE));
    lineOfRow.push(line);
  }

  const starts: Cell[] = [];
  const exits: Cell[] = [];
  grid.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      if (ch === START) starts.push(cell(c, r));
      else if (ch === EXIT) exits.push(cell(c, r));
    });
  });
  if (starts.length === 0) throw new MazeFormatError('на схеме нет старта S');
  if (starts.length > 1)
    throw new MazeFormatError(`второй старт S (позиция ${starts[1].col + 1}); старт должен быть один`, lineOfRow[starts[1].row]);
  if (exits.length === 0) throw new MazeFormatError('на схеме нет выхода E');

  const onBorder = (c: number, r: number) => c === 0 || r === 0 || c === width - 1 || r === height - 1;
  for (const e of exits) {
    if (!onBorder(e.col, e.row))
      throw new MazeFormatError(`выход E (позиция ${e.col + 1}) должен быть в наружной изгороди`, lineOfRow[e.row]);
  }
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (onBorder(c, r) && grid[r][c] !== HEDGE && grid[r][c] !== EXIT)
        throw new MazeFormatError(`дыра в наружной изгороди (позиция ${c + 1}); на краю допустимы только # и E`, lineOfRow[r]);
    }
  }

  const maze = new Maze(meta.get('name') || defaultName, grid, starts[0], exits, meta, source);
  if (shortestPathLength(maze) === undefined) throw new MazeFormatError('от старта S нельзя дойти ни до одного выхода E');
  return maze;
}

/** Байты файла → текст: UTF-8, а если файл сохранён «Блокнотом» в старой кодировке — Windows-1251. */
export function decodeMazeBytes(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1251').decode(bytes);
  }
}

/** Имя файла без пути и расширения — название по умолчанию. */
export function baseName(fileName: string): string {
  return fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '');
}

export function loadMazeFromBytes(bytes: Uint8Array, fileName: string): Maze {
  return parseMaze(decodeMazeBytes(bytes), baseName(fileName), fileName);
}

export { shortestPathLength } from './pathfinding.ts';
