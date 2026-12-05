// Генератор садовых лабиринтов в формате YZL v1. Node 24 запускает TypeScript напрямую:
//
//   npm run generate -- --cols 12 --rows 10 --seed 5 --loops 0.04 --name "Новый сад" --out mazes/04-novyi-sad.txt
//
// Размер — в «клетках» дорожки: в файле схема займёт (2*cols+1) x (2*rows+1) символов.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';

import { formatMaze, generateMaze } from '../src/core/generator.ts';
import { parseMaze } from '../src/core/parser.ts';
import { shortestPathLength } from '../src/core/pathfinding.ts';

const { values: a } = parseArgs({
  options: {
    cols: { type: 'string', default: '10' },
    rows: { type: 'string', default: '10' },
    seed: { type: 'string' },
    loops: { type: 'string', default: '0' },
    plaza: { type: 'string', default: '0' },
    name: { type: 'string', default: 'Безымянный сад' },
    difficulty: { type: 'string', default: '' },
    description: { type: 'string', default: '' },
    out: { type: 'string' },
  },
});

const seed = a.seed !== undefined ? Number(a.seed) : Math.floor(Math.random() * 2 ** 32);
const grid = generateMaze(Number(a.cols), Number(a.rows), seed, Number(a.loops), Number(a.plaza));
const text = formatMaze(grid, a.name!, a.difficulty, a.description);
const maze = parseMaze(text);   // самопроверка: файл должен читаться игрой
if (a.out) {
  mkdirSync(dirname(a.out), { recursive: true });
  writeFileSync(a.out, text, 'utf8');
  console.error(`${a.out}: ${maze.width}x${maze.height}, seed ${seed}, кратчайший путь до выхода — ${shortestPathLength(maze)} шагов`);
} else {
  process.stdout.write(text);
}
