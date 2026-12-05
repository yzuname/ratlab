// Лабиринты: встроенные в сборку (из папки mazes/) и открытые посетителем из файла.

import type { Maze } from './core/maze.ts';
import { baseName, loadMazeFromBytes, parseMaze } from './core/parser.ts';

export interface MazeEntry {
  id: string;           // имя файла без расширения — для ?maze=...
  fileName: string;
  maze?: Maze;
  error?: string;
}

const files = import.meta.glob('../mazes/*.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function entry(fileName: string, load: () => Maze): MazeEntry {
  try {
    return { id: baseName(fileName), fileName, maze: load() };
  } catch (e) {
    return { id: baseName(fileName), fileName, error: e instanceof Error ? e.message : String(e) };
  }
}

export function builtinMazes(): MazeEntry[] {
  return Object.entries(files)
    .map(([path, text]) => {
      const fileName = path.replace(/^.*\//, '');
      return entry(fileName, () => parseMaze(text, baseName(fileName), fileName));
    })
    .sort((a, b) => a.fileName.localeCompare(b.fileName));
}

/** Файл, выбранный кнопкой «Открыть файл…» или перетащенный в окно. */
export async function loadUserFile(file: File): Promise<MazeEntry> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return entry(file.name, () => loadMazeFromBytes(bytes, file.name));
}
