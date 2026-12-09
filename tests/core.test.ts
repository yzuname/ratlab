import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { moveCircle, pushFromCircles } from '../src/core/collision.ts';
import {
  PORTRAIT_MAX_FOV, STICK_DEADZONE, STICK_RUN_THRESHOLD, clampAxis, computeCameraFov, evaluateStick, scaleMoveVector,
} from '../src/core/controls.ts';
import {
  DOOR_INTERACT_RADIUS, DOOR_OPEN_DURATION, backspaceLock, createExitDoors, doorInnerFace, isPassable, lockedDoorNear,
  submitLock, typeLockDigit, updateLock,
} from '../src/core/doors.ts';
import { formatMaze, generateMaze } from '../src/core/generator.ts';
import {
  DESKTOP_MAX_ANISOTROPY, DESKTOP_MAX_DPR, DESKTOP_SHADOW_MAP_SIZE, DESKTOP_WALL_MAP_SIZE,
  MOBILE_MAX_ANISOTROPY, MOBILE_MAX_DPR, MOBILE_SHADOW_MAP_SIZE, MOBILE_WALL_MAP_SIZE,
  computeGraphicsProfile,
} from '../src/core/graphics.ts';
import {
  TRAINING_FACTORS, chooseWall, createJunctionHints, createPlazaHints, createTaskDeck, findJunctions, findPlazas,
  hintWalls, makeTask, parseTrainingFactor, startFacing, wallKey,
} from '../src/core/hints.ts';
import { EAST, EXIT, NORTH, addCells, cell, cellKey, type Maze } from '../src/core/maze.ts';
import { MazeFormatError, loadMazeFromBytes, parseMaze } from '../src/core/parser.ts';
import { distanceToExit, shortestPath, shortestPathLength } from '../src/core/pathfinding.ts';
import { hashString, seededRandom } from '../src/core/random.ts';
import {
  MIN_GAP_BETWEEN_TUBES, MIN_TUBE_SKIP, createTubeDoors, enteredTube, findTubes,
} from '../src/core/tubes.ts';
import { findWallMaps } from '../src/core/wallMaps.ts';

const MAZES = join(dirname(fileURLToPath(import.meta.url)), '..', 'mazes');
const loadBundled = (name: string) => loadMazeFromBytes(readFileSync(join(MAZES, name)), name);
const bundled = () => readdirSync(MAZES).filter((f) => f.endsWith('.txt')).sort();
const tubesOf = (m: Maze) => findTubes(m, findWallMaps(m));

describe('формат файлов', () => {
  it('разбирает хороший файл', () => {
    const m = parseMaze(
      '; комментарий\nname: Тест\ndifficulty: лёгкий\nspeech: Погнали за сыром!\n---\n#####\n#S..#\n### #\n#   E\n#####\n---\n' +
        'заметки после схемы игнорируются: ### S E\n',
    );
    expect(m.name).toBe('Тест');
    expect(m.difficulty).toBe('лёгкий');
    expect(m.speech).toBe('Погнали за сыром!');
    expect([m.width, m.height]).toEqual([5, 5]);
    expect(m.start).toEqual(cell(1, 1));
    expect(m.exits).toEqual([cell(4, 3)]);
    expect(m.grid[1]).toBe('#S  #');   // точка — тоже дорожка
    expect(shortestPathLength(m)).toBe(5);
  });

  it('понимает переводы строк Windows, BOM и имя по умолчанию', () => {
    const m = parseMaze('\uFEFF---\r\n###\r\n#S#\r\n#E#\r\n', 'файл');
    expect(m.name).toBe('файл');
    expect(m.height).toBe(3);
  });

  it('дополняет короткие строки стеной', () => {
    expect(parseMaze('---\n#####\n#S  E\n###\n').grid[2]).toBe('#####');
  });

  it('читает файлы в кодировке Windows-1251', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('name: '), 0xd1, 0xfb, 0xf0,   // «Сыр»
      ...new TextEncoder().encode('\n---\n###\n#S#\n#E#\n'),
    ]);
    expect(loadMazeFromBytes(bytes, 'old.txt').name).toBe('Сыр');
  });

  it.each([
    ['name: x\n#####\n', 'после строки ---', 2],
    ['name: x\n', 'не найдена строка ---', undefined],
    ['---\n#####\n#S#X#\n#####\n', 'неизвестный символ «X»', 3],
    ['---\n#####\n#S#Ж#\n#####\n', 'неизвестный символ «Ж» в позиции 4', 3],
    ['---\n#####\n# # #\n##E##\n', 'нет старта', undefined],
    ['---\n#####\n#S#S#\n##E##\n', 'второй старт', 3],
    ['---\n#####\n#S  #\n#####\n', 'нет выхода', undefined],
    ['---\n#####\n#S E#\n#####\n', 'должен быть в наружной стене', 3],
    ['---\n#####\n#S   \n##E##\n', 'нельзя дойти', undefined],   // хвостовые пробелы срезаются → стена
    ['---\n## ##\n#S  #\n##E##\n', 'дыра в наружной стене', 2],
    ['---\n#####\n#S###\n####E\n', 'нельзя дойти', undefined],
    ['---\n####\n\n#S E\n', 'пустая строка', 3],
    ['---\n#####\n#S\t E\n#####\n', 'табуляции', 3],
    ['bad header line\n---\n', 'ключ: значение', 1],
  ])('сообщает об ошибке: %j', (text, fragment, line) => {
    try {
      parseMaze(text);
      expect.unreachable('ожидалась ошибка');
    } catch (e) {
      expect(e).toBeInstanceOf(MazeFormatError);
      expect((e as MazeFormatError).reason).toContain(fragment);
      if (line !== undefined) expect((e as MazeFormatError).line).toBe(line);
    }
  });

  it('все лабиринты из папки mazes корректны и совпадают с эталоном длин путей', () => {
    expect(bundled().length).toBeGreaterThanOrEqual(3);
    for (const f of bundled()) expect(shortestPathLength(loadBundled(f))).toBeDefined();
    expect(shortestPathLength(loadBundled('01-airlock.txt'))).toBe(103);
    expect(shortestPathLength(loadBundled('02-orbit.txt'))).toBe(89);
    expect(shortestPathLength(loadBundled('03-hatfield.txt'))).toBe(166);
    expect(shortestPathLength(loadBundled('04-gamma.txt'))).toBe(275);
  });
});

describe('поиск пути', () => {
  it('возвращает непрерывный кратчайший путь от старта до выхода', () => {
    for (const f of bundled()) {
      const m = loadBundled(f);
      const path = shortestPath(m)!;
      expect(path).toBeDefined();
      expect(path[0]).toEqual(m.start);
      expect(m.exits).toContainEqual(path[path.length - 1]);
      expect(path.length - 1).toBe(shortestPathLength(m));
      for (let i = 1; i < path.length; i++) {
        const manhattan = Math.abs(path[i].col - path[i - 1].col) + Math.abs(path[i].row - path[i - 1].row);
        expect(manhattan).toBe(1);
        expect(m.isWalkableCell(path[i])).toBe(true);
      }
    }
  });
});

describe('генератор', () => {
  it.each([[0, 0], [0.05, 0], [0.03, 3]])('детерминирован и выдаёт корректный лабиринт (loops=%s, plaza=%s)', (loops, plaza) => {
    const a = generateMaze(9, 7, 42, loops, plaza);
    expect(generateMaze(9, 7, 42, loops, plaza)).toEqual(a);
    const m = parseMaze(formatMaze(a, 'g'));
    expect([m.width, m.height]).toEqual([19, 15]);
    expect(m.exits).toHaveLength(1);
    expect(shortestPathLength(m)).toBeDefined();
  });

  it('хэш строки детерминирован', () => {
    expect(hashString('01-airlock.txt')).toBe(hashString('01-airlock.txt'));
    expect(hashString('01-airlock.txt')).not.toBe(hashString('02-orbit.txt'));
  });
});

describe('столкновения', () => {
  const T = 2;
  const R = 0.3;
  // Сплошная стена gx=1 (x от 2 до 4) и отдельный блок в клетке (3, 0): x 6..8, z 0..2.
  const isSolid = (gx: number, gz: number) => gx === 1 || (gx === 3 && gz === 0);

  it('свободное движение', () => {
    const p = moveCircle(1, 3, 0.5, 0, R, isSolid, T);
    expect(p.x).toBeCloseTo(1.5);
    expect(p.z).toBeCloseTo(3);
  });
  it('останавливается у стены и скользит вдоль неё', () => {
    expect(moveCircle(4 + R + 0.5, 3, -2, 0, R, isSolid, T).x).toBeCloseTo(4 + R);
    const p = moveCircle(4.5, 3, -1, 1, R, isSolid, T);
    expect(p.x).toBeCloseTo(4 + R);
    expect(p.z).toBeCloseTo(4);
  });
  it('не проскакивает сквозь стену на огромном шаге', () => {
    expect(moveCircle(4.5, 3, -50, 0, R, isSolid, T).x).toBeGreaterThanOrEqual(4 + R - 1e-4);
  });
  it('выталкивает из угла блока', () => {
    const p = moveCircle(5.5, 2.5, 0.4, -0.4, R, isSolid, T);
    expect(Math.hypot(p.x - 6, p.z - 2)).toBeGreaterThanOrEqual(R - 1e-4);
  });
  it('стойка выталкивает игрока', () => {
    const p = pushFromCircles(1.1, 1, R, [{ x: 1, z: 1, r: 0.05 }]);
    expect(p.x).toBeCloseTo(1 + R + 0.05);
    expect(p.z).toBeCloseTo(1);
  });
});

describe('подсказки', () => {
  // Т-развилка в (3,1): налево тупик, направо — выход, вниз — старт.
  const T_MAZE = '---\n#######\n#     E\n### ###\n###S###\n#######\n';

  it('на Т-развилке правильная стрелка ведёт к выходу', () => {
    const m = parseMaze(T_MAZE);
    expect(findJunctions(m)).toEqual([cell(3, 1)]);
    const [h, ...rest] = createJunctionHints(m, seededRandom(1));
    expect(rest).toHaveLength(0);
    expect(h.facing).toEqual(NORTH);   // висит на стене напротив прихода
    expect(h.onStand).toBe(false);
    expect(h.arrows).toHaveLength(3);
    const correct = h.arrows.filter((a) => a.correct);
    expect(correct).toHaveLength(1);
    expect(correct[0].direction).toEqual(EAST);
    expect(correct[0].label).toBe(h.task.answer);
    expect(new Set(h.arrows.map((a) => a.label)).size).toBe(3);
  });

  it('на перекрёстке без стен карточка на стойке с четырьмя стрелками', () => {
    const m = parseMaze('---\n#######\n### ###\n### ###\n#S    E\n### ###\n### ###\n#######\n');
    const [h] = createJunctionHints(m, seededRandom(3));
    expect(h.onStand).toBe(true);
    expect(h.arrows).toHaveLength(4);
    expect(h.arrows.find((a) => a.correct)!.direction).toEqual(EAST);
  });

  it('неправильные ответы различны и не совпадают с правильным', () => {
    const rand = seededRandom(5);
    for (let i = 0; i < 500; i++) {
      const t = makeTask(rand, 3);
      expect(t.wrong).toHaveLength(3);
      expect(t.wrong).not.toContain(t.answer);
      expect(new Set(t.wrong).size).toBe(3);
      for (const v of t.wrong) expect(v).toBeGreaterThan(0);
    }
  });

  it('тренировка конкретной цифры фиксирует один из множителей во всех примерах', () => {
    for (const f of TRAINING_FACTORS) {
      expect(parseTrainingFactor(f)).toBe(f);
      expect(parseTrainingFactor(String(f))).toBe(f);
    }
    for (const bad of [null, undefined, '', '0', '1', '10', '3.5', 'abc', -5]) {
      expect(parseTrainingFactor(bad)).toBeUndefined();
    }

    const rand = seededRandom(17);
    for (const factor of TRAINING_FACTORS) {
      let leftCount = 0;
      let rightCount = 0;
      for (let i = 0; i < 80; i++) {
        const t = makeTask(rand, 3, factor);
        const [a, b] = t.expr.split(' × ').map(Number);
        expect(a === factor || b === factor).toBe(true);
        expect(a).toBeGreaterThanOrEqual(2);
        expect(a).toBeLessThanOrEqual(9);
        expect(b).toBeGreaterThanOrEqual(2);
        expect(b).toBeLessThanOrEqual(9);
        expect(t.answer).toBe(a * b);
        expect(t.wrong).toHaveLength(3);
        expect(t.wrong).not.toContain(t.answer);
        expect(new Set(t.wrong).size).toBe(3);
        if (a === factor && b !== factor) leftCount++;
        if (b === factor && a !== factor) rightCount++;
      }
      expect(leftCount).toBeGreaterThan(0);
      expect(rightCount).toBeGreaterThan(0);
    }

    // Сквозная проверка: общая колода на развилки, ангар, шлюзы и трубы даёт равномерное покрытие ×7
    const m = loadBundled('03-hatfield.txt');
    const r = seededRandom(23);
    const deck7 = createTaskDeck(r, 7);
    const allTasks = [
      ...createJunctionHints(m, r, deck7).map((h) => h.task),
      ...createPlazaHints(m, r, deck7).map((h) => h.task),
      ...createExitDoors(m, r, 2, deck7).map((d) => d.task),
      ...createTubeDoors(m, findWallMaps(m), r, 2, deck7).map((d) => d.task),
    ];
    expect(allTasks.length).toBeGreaterThan(25);
    const seenOther = new Map<number, number>();
    for (const t of allTasks) {
      const [a, b] = t.expr.split(' × ').map(Number);
      expect(a === 7 || b === 7).toBe(true);
      expect(t.answer).toBe(a * b);
      const other = a === 7 ? b : a;
      seenOther.set(other, (seenOther.get(other) ?? 0) + 1);
    }
    expect(seenOther.size).toBe(TRAINING_FACTORS.length);
    const counts = [...seenOther.values()];
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });

  it('колода примеров не повторяет пары до исчерпания и не допускает дублей подряд', () => {
    const keyOf = (expr: string) => {
      const [a, b] = expr.split(' × ').map(Number);
      return a <= b ? `${a}×${b}` : `${b}×${a}`;
    };

    // Полная таблица: 36 уникальных пар без повторов в каждом круге и без совпадений на стыке
    const full = createTaskDeck(seededRandom(31));
    let prev = '';
    for (let round = 0; round < 5; round++) {
      const seen = new Set<string>();
      for (let i = 0; i < 36; i++) {
        const k = keyOf(full(2).expr);
        expect(k).not.toBe(prev);
        expect(seen.has(k)).toBe(false);
        seen.add(k);
        prev = k;
      }
      expect(seen.size).toBe(36);
    }

    // Режим одной цифры: все 8 пар в каждом круге и ноль дублей подряд
    for (const factor of TRAINING_FACTORS) {
      const deck = createTaskDeck(seededRandom(100 + factor), factor);
      let prevKey = '';
      for (let round = 0; round < 10; round++) {
        const seen = new Set<string>();
        for (let i = 0; i < 8; i++) {
          const k = keyOf(deck(2).expr);
          expect(k).not.toBe(prevKey);
          expect(seen.has(k)).toBe(false);
          seen.add(k);
          prevKey = k;
        }
        expect(seen.size).toBe(8);
      }
    }

    // В «Хетфилд-1840» в режиме «Все» все примеры во всём лабиринте уникальны
    const m = loadBundled('03-hatfield.txt');
    const r = seededRandom(42);
    const deckAll = createTaskDeck(r);
    const tasks = [
      ...createJunctionHints(m, r, deckAll).map((h) => h.task),
      ...createPlazaHints(m, r, deckAll).map((h) => h.task),
      ...createExitDoors(m, r, 2, deckAll).map((d) => d.task),
      ...createTubeDoors(m, findWallMaps(m), r, 2, deckAll).map((d) => d.task),
    ];
    expect(new Set(tasks.map((t) => keyOf(t.expr))).size).toBe(tasks.length);
  });

  it('в каждом лабиринте правильные стрелки ведут к выходу', () => {
    for (const f of bundled()) {
      const m = loadBundled(f);
      const dist = distanceToExit(m);
      const hints = createJunctionHints(m, seededRandom(2));
      expect(hints.length).toBeGreaterThan(0);
      for (const h of hints) {
        const correct = h.arrows.find((a) => a.correct)!;
        expect(dist(addCells(h.cell, correct.direction))).toBe(dist(h.cell) - 1);
        if (h.onStand) expect(h.arrows).toHaveLength(4);
        else expect(m.isWalkableCell(addCells(h.cell, h.facing))).toBe(false);   // карточка висит на стене
      }
    }
  });

  it('старт в ангаре — план ангара прямо перед игроком', () => {
    const m = loadBundled('04-gamma.txt');
    const plazas = findPlazas(m);
    expect(plazas).toHaveLength(1);
    expect(plazas[0]).toHaveLength(25);   // ангар 5x5 вокруг старта
    const [h, ...rest] = createPlazaHints(m, seededRandom(4));
    expect(rest).toHaveLength(0);
    expect(h.here).toEqual(m.start);
    expect(h.stand).toEqual(addCells(m.start, startFacing(m)));
    expect(h.arrows).toHaveLength(5);   // два на север, запад, восток, юг
    const dist = distanceToExit(m);
    const best = Math.min(...h.arrows.map((e) => dist(addCells(e.from, e.direction))));
    const correct = h.arrows.filter((e) => e.correct);
    expect(correct).toHaveLength(1);
    expect(correct[0].label).toBe(h.task.answer);
    expect(dist(addCells(correct[0].from, correct[0].direction))).toBe(best);
    expect(new Set(h.arrows.map((e) => e.label)).size).toBe(5);
    expect(findPlazas(loadBundled('01-airlock.txt'))).toHaveLength(0);
    expect(findPlazas(loadBundled('02-orbit.txt'))).toHaveLength(0);
  });
});

describe('настенные карты лабиринта', () => {
  it('расставляет карты на свободных стенах во всех встроенных лабиринтах без конфликта с подсказками', () => {
    const counts: number[] = [];
    for (const f of bundled()) {
      const m = loadBundled(f);
      const spots = findWallMaps(m);
      expect(spots).toEqual(findWallMaps(m));   // детерминированность
      expect(spots.length).toBeGreaterThanOrEqual(2);
      counts.push(spots.length);

      const occupied = hintWalls(m);
      const seenCells = new Set<string>();
      for (const spot of spots) {
        const ck = cellKey(spot.cell);
        expect(seenCells.has(ck)).toBe(false);
        seenCells.add(ck);
        expect(m.isWalkableCell(spot.cell)).toBe(true);
        expect(m.tile(spot.cell.col, spot.cell.row)).not.toBe(EXIT);
        const wall = addCells(spot.cell, spot.facing);
        expect(m.isWall(wall.col, wall.row)).toBe(true);
        expect(occupied.has(wallKey(spot.cell, spot.facing))).toBe(false);
      }
    }
    // Чем крупнее лабиринт, тем больше настенных карт
    expect(counts[2]).toBeGreaterThan(counts[0]);
  });

  it('находит место хотя бы для одной карты в маленьком лабиринте и не перекрывает развилку', () => {
    const m = parseMaze('---\n#######\n#     E\n### ###\n###S###\n#######\n');
    const spots = findWallMaps(m);
    expect(spots.length).toBeGreaterThanOrEqual(1);
    const [j] = findJunctions(m);
    const jWall = chooseWall(m, j)!;
    for (const s of spots) {
      const wall = addCells(s.cell, s.facing);
      expect(m.isWall(wall.col, wall.row)).toBe(true);
      expect(wallKey(s.cell, s.facing)).not.toBe(wallKey(j, jWall));
    }
  });
});


describe('дверь шлюза с кодовым замком', () => {
  const SIMPLE = '---\n#####\n#S  E\n#####\n';
  const type = (door: Parameters<typeof typeLockDigit>[0], digits: string) => [...digits].map((d) => typeLockDigit(door, d));

  it('заперта и блокирует выход до ввода правильного ответа', () => {
    const m = parseMaze(SIMPLE);
    const doors = createExitDoors(m, seededRandom(7), 2);
    expect(doors).toHaveLength(1);
    const [door] = doors;
    expect(door.state).toBe('locked');
    expect(isPassable(door)).toBe(false);

    // Ввод включается у внутренней грани выхода (x = 8, z = 3)
    expect(door.face).toEqual({ x: 8, z: 3, nx: -1, nz: 0 });
    expect(lockedDoorNear(doors, door.face.x - DOOR_INTERACT_RADIUS - 0.5, door.face.z)).toBeUndefined();
    expect(lockedDoorNear(doors, door.face.x - 1.0, door.face.z)).toBe(door);

    // Неверный ответ сбрасывает ввод, дверь остаётся запертой
    const wrong = door.task.answer === 99 ? '88' : '99';
    expect(type(door, wrong)).toEqual(['typed', 'typed']);
    expect(backspaceLock(door)).toBe('typed');
    expect(door.input).toBe(wrong[0]);
    expect(type(door, wrong[1])).toEqual(['typed']);
    expect(submitLock(door)).toBe('wrong');
    expect(door.state).toBe('locked');
    expect(door.input).toBe('');
    expect(door.feedback).toBe('wrong');

    // Правильный ответ запускает открытие без Enter
    expect(type(door, String(door.task.answer)).at(-1)).toBe('unlocked');
    expect(door.state).toBe('opening');
    expect(door.feedback).toBe('correct');
    expect(lockedDoorNear(doors, door.face.x - 0.5, door.face.z)).toBeUndefined();

    // В середине открытия дверь ещё не пропускает, после открытия — свободна
    updateLock(door, DOOR_OPEN_DURATION * 0.4);
    expect(door.state).toBe('opening');
    expect(isPassable(door)).toBe(false);
    updateLock(door, DOOR_OPEN_DURATION * 0.7);
    expect(door.state).toBe('open');
    expect(door.openProgress).toBe(1);
    expect(isPassable(door)).toBe(true);
  });

  it('внутренняя грань выхода на всех четырёх сторонах лабиринта', () => {
    const north = parseMaze('---\n##E##\n# S #\n#####\n');
    const south = parseMaze('---\n#####\n# S #\n##E##\n');
    const west = parseMaze('---\n#####\nE S #\n#####\n');
    const east = parseMaze('---\n#####\n# S E\n#####\n');
    expect(doorInnerFace(north, north.exits[0], 2)).toEqual({ x: 5, z: 2, nx: 0, nz: 1 });
    expect(doorInnerFace(south, south.exits[0], 2)).toEqual({ x: 5, z: 4, nx: 0, nz: -1 });
    expect(doorInnerFace(west, west.exits[0], 2)).toEqual({ x: 2, z: 3, nx: 1, nz: 0 });
    expect(doorInnerFace(east, east.exits[0], 2)).toEqual({ x: 8, z: 3, nx: -1, nz: 0 });
  });
});

describe('трубы ускоренного прохода', () => {
  it('стоят на длинных коридорах всех встроенных лабиринтов и ведут вперёд по кратчайшему пути', () => {
    for (const f of bundled()) {
      const m = loadBundled(f);
      const dist = distanceToExit(m);
      const tubes = tubesOf(m);
      expect(tubes).toEqual(tubesOf(m));   // детерминированность
      expect(tubes.length).toBeGreaterThanOrEqual(2);

      const occupied = hintWalls(m);
      const wallMapCells = new Set(findWallMaps(m).map((s) => cellKey(s.cell)));
      for (const t of tubes) {
        expect(m.isWalkableCell(t.entryCell)).toBe(true);
        expect(m.isWalkableCell(t.targetCell)).toBe(true);
        expect(m.tile(t.targetCell.col, t.targetCell.row)).not.toBe(EXIT);
        const wall = addCells(t.entryCell, t.facing);
        expect(m.isWall(wall.col, wall.row)).toBe(true);
        expect(occupied.has(wallKey(t.entryCell, t.facing))).toBe(false);
        expect(wallMapCells.has(cellKey(t.entryCell))).toBe(false);

        expect(dist(t.entryCell) - dist(t.targetCell)).toBe(t.skipSteps);
        expect(t.skipSteps).toBeGreaterThanOrEqual(MIN_TUBE_SKIP);
        // Взгляд после трубы направлен на шаг ближе к выходу
        expect(dist(addCells(t.targetCell, t.targetFacing))).toBe(dist(t.targetCell) - 1);
      }

      // Между выходом одной трубы и входом следующей всегда есть пеший участок
      const path = shortestPath(m)!;
      const idxOf = (c: { col: number; row: number }) => path.findIndex((p) => cellKey(p) === cellKey(c));
      for (let i = 1; i < tubes.length; i++) {
        expect(idxOf(tubes[i].entryCell) - idxOf(tubes[i - 1].targetCell)).toBeGreaterThanOrEqual(MIN_GAP_BETWEEN_TUBES);
      }
      for (const a of tubes) {
        for (const b of tubes) {
          expect(Math.hypot(a.targetCell.col - b.entryCell.col, a.targetCell.row - b.entryCell.row))
            .toBeGreaterThanOrEqual(2.5);
        }
      }
    }
  });

  it('дверца отпирается кодом, пролёт начинается только у открытого входа', () => {
    const m = loadBundled('01-airlock.txt');
    const doors = createTubeDoors(m, findWallMaps(m), seededRandom(11), 2);
    const [tube] = doors;
    const nearX = tube.face.x + tube.face.nx * 0.5;
    const nearZ = tube.face.z + tube.face.nz * 0.5;
    expect(lockedDoorNear(doors, nearX, nearZ)).toBe(tube);
    expect(enteredTube(doors, nearX, nearZ)).toBeUndefined();

    for (const d of String(tube.task.answer)) typeLockDigit(tube, d);
    expect(tube.state).toBe('opening');
    updateLock(tube, DOOR_OPEN_DURATION * 0.4);
    expect(enteredTube(doors, nearX, nearZ)).toBeUndefined();
    updateLock(tube, DOOR_OPEN_DURATION * 0.7);
    expect(enteredTube(doors, nearX, nearZ)).toBe(tube);
  });

  it('в коротком лабиринте без длинных коридоров труб нет', () => {
    expect(tubesOf(parseMaze('---\n#######\n#S    E\n#######\n'))).toHaveLength(0);
  });
});

describe('мобильная камера и сенсорный стик', () => {
  it('адаптивный FOV сохраняет базовый угол в ландшафте и расширяет обзор в портрете', () => {
    expect(computeCameraFov(16 / 9, 68)).toBe(68);
    expect(computeCameraFov(1, 68)).toBe(68);
    expect(computeCameraFov(0, 68)).toBe(68);

    // 360×640 (aspect = 0.5625): горизонтальный FOV сохраняется на уровне ~68°
    const fov360 = computeCameraFov(360 / 640, 68);
    expect(fov360).toBeGreaterThan(95);
    expect(fov360).toBeLessThan(PORTRAIT_MAX_FOV);
    const hFov360 = (2 * Math.atan(Math.tan((fov360 * Math.PI) / 360) * (360 / 640)) * 180) / Math.PI;
    expect(hFov360).toBeCloseTo(68, 1);

    // 390×844 (aspect ≈ 0.462): ограничивается сверху и даёт горизонтальный обзор в районе 65–75°
    const fov390 = computeCameraFov(390 / 844, 68);
    expect(fov390).toBeLessThanOrEqual(PORTRAIT_MAX_FOV);
    const hFov390 = (2 * Math.atan(Math.tan((fov390 * Math.PI) / 360) * (390 / 844)) * 180) / Math.PI;
    expect(hFov390).toBeGreaterThanOrEqual(65);
    expect(hFov390).toBeLessThanOrEqual(75);

    // Экстремально узкое окно не уходит в бесконечность
    expect(computeCameraFov(0.1, 68)).toBe(PORTRAIT_MAX_FOV);
  });

  it('виртуальный стик учитывает мёртвую зону, плавность, ограничение радиуса и порог бега', () => {
    const R = 50;
    // Центр и внутри мёртвой зоны — движения нет
    expect(evaluateStick(0, 0, R)).toEqual({ forward: 0, side: 0, run: false, knobX: 0, knobY: 0, magnitude: 0 });
    const tiny = evaluateStick(R * STICK_DEADZONE * 0.9, 0, R);
    expect(tiny.forward).toBe(0);
    expect(tiny.side).toBe(0);
    expect(tiny.run).toBe(false);

    // Лёгкий наклон вверх (dy < 0) — спокойный шаг вперёд, без бега
    const halfUp = evaluateStick(0, -R * 0.55, R);
    expect(halfUp.forward).toBeCloseTo(0.5);
    expect(halfUp.side).toBeCloseTo(0);
    expect(halfUp.run).toBe(false);
    expect(halfUp.knobY).toBeCloseTo(-R * 0.55);

    // Ровно на пороге бега — ещё шаг, чуть выше 85% — уже бег
    expect(evaluateStick(0, -R * STICK_RUN_THRESHOLD, R).run).toBe(false);
    const running = evaluateStick(0, -R * (STICK_RUN_THRESHOLD + 0.02), R);
    expect(running.run).toBe(true);
    expect(running.forward).toBeGreaterThan(0.8);
    expect(running.forward).toBeLessThanOrEqual(1);

    // Палец далеко за пределами круга — ручка зажата на maxRadius, длина вектора = 1
    const farDiag = evaluateStick(200, 200, R);
    expect(Math.hypot(farDiag.knobX, farDiag.knobY)).toBeCloseTo(R);
    expect(Math.hypot(farDiag.forward, farDiag.side)).toBeCloseTo(1);
    expect(farDiag.side).toBeGreaterThan(0);
    expect(farDiag.forward).toBeLessThan(0);
    expect(farDiag.run).toBe(true);
  });

  it('пропорциональное масштабирование скорости сохраняет малый наклон стика и нормирует диагональ клавиатуры', () => {
    // Смотрим на север: forward = (0, -1), right = (1, 0)
    const speed = 2.0;
    expect(scaleMoveVector(0, -1, 1, 0, 0, 0, speed)).toEqual({ vx: 0, vz: 0 });

    // Половинный наклон стика вперёд даёт половину скорости
    const slow = scaleMoveVector(0, -1, 1, 0, 0.5, 0, speed);
    expect(slow.vx).toBeCloseTo(0);
    expect(slow.vz).toBeCloseTo(-1.0);

    // Полный наклон вперёд — полная скорость
    const full = scaleMoveVector(0, -1, 1, 0, 1, 0, speed);
    expect(Math.hypot(full.vx, full.vz)).toBeCloseTo(speed);

    // Диагональ клавиатуры W+D (len = √2) не разгоняет выше speed
    const diag = scaleMoveVector(0, -1, 1, 0, 1, 1, speed);
    expect(Math.hypot(diag.vx, diag.vz)).toBeCloseTo(speed);
    expect(diag.vx).toBeCloseTo(speed / Math.SQRT2);
    expect(diag.vz).toBeCloseTo(-speed / Math.SQRT2);

    expect(clampAxis(1.8)).toBe(1);
    expect(clampAxis(-2.5)).toBe(-1);
    expect(clampAxis(0.35)).toBe(0.35);
  });
});

describe('графический профиль (десктоп и смартфон)', () => {
  it('на десктопе сохраняет полные лимиты DPR, теней, анизотропии и настенных карт', () => {
    const profile = computeGraphicsProfile({
      mobile: false,
      devicePixelRatio: 3,
      maxTextureSize: 8192,
      maxAnisotropy: 16,
    });
    expect(profile).toEqual({
      mobile: false,
      pixelRatio: DESKTOP_MAX_DPR,
      shadowMapSize: DESKTOP_SHADOW_MAP_SIZE,
      anisotropy: DESKTOP_MAX_ANISOTROPY,
      wallMapSize: DESKTOP_WALL_MAP_SIZE,
    });
  });

  it('в мобильном профиле ограничивает DPR 1.5, тени 1024, анизотропию 4 и уменьшает настенные карты', () => {
    const profile = computeGraphicsProfile({
      mobile: true,
      devicePixelRatio: 3,
      maxTextureSize: 4096,
      maxAnisotropy: 16,
    });
    expect(profile).toEqual({
      mobile: true,
      pixelRatio: MOBILE_MAX_DPR,
      shadowMapSize: MOBILE_SHADOW_MAP_SIZE,
      anisotropy: MOBILE_MAX_ANISOTROPY,
      wallMapSize: MOBILE_WALL_MAP_SIZE,
    });
    expect(profile.wallMapSize).toBeLessThan(DESKTOP_WALL_MAP_SIZE);
  });

  it('учитывает реальные аппаратные ограничения WebGL и некорректные входные значения', () => {
    const weakGpu = computeGraphicsProfile({
      mobile: true,
      devicePixelRatio: 1.25,
      maxTextureSize: 512,
      maxAnisotropy: 2,
    });
    expect(weakGpu.pixelRatio).toBe(1.25);
    expect(weakGpu.shadowMapSize).toBe(512);
    expect(weakGpu.anisotropy).toBe(2);
    expect(weakGpu.wallMapSize).toBe(MOBILE_WALL_MAP_SIZE);

    const tinyTex = computeGraphicsProfile({
      mobile: false,
      devicePixelRatio: Number.NaN,
      maxTextureSize: 256,
      maxAnisotropy: 0,
    });
    expect(tinyTex.pixelRatio).toBe(1);
    expect(tinyTex.shadowMapSize).toBe(256);
    expect(tinyTex.wallMapSize).toBe(256);
    expect(tinyTex.anisotropy).toBe(1);
  });
});
