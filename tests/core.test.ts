import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { moveCircle, pushFromCircles } from '../src/core/collision.ts';
import {
  DOOR_INTERACT_RADIUS, DOOR_OPEN_DURATION, ExitDoorManager, doorInnerFace,
} from '../src/core/exitDoor.ts';
import { formatMaze, generateMaze, hashString, seededRandom } from '../src/core/generator.ts';
import {
  TASK_GENERATORS, chooseWall, createJunctionHints, createPlazaHints, findJunctions, findPlazas, getTaskGenerator,
  multiplicationTasks, startFacing, toRelative,
} from '../src/core/hints.ts';
import { EAST, EXIT, NORTH, SOUTH, WEST, addCells, cell, cellKey } from '../src/core/maze.ts';
import { MazeFormatError, loadMazeFromBytes, parseMaze } from '../src/core/parser.ts';
import { distanceToExit, shortestPath, shortestPathLength } from '../src/core/pathfinding.ts';
import {
  MIN_GAP_BETWEEN_PORTALS, MIN_PORTAL_SKIP, PORTAL_COOLDOWN, PortalDoorManager, findPortalDoors, portalWallFace,
} from '../src/core/portalDoors.ts';
import { findWallMaps } from '../src/core/wallMaps.ts';

const MAZES = join(dirname(fileURLToPath(import.meta.url)), '..', 'mazes');
const loadBundled = (name: string) => loadMazeFromBytes(readFileSync(join(MAZES, name)), name);
const bundled = () => readdirSync(MAZES).filter((f) => f.endsWith('.txt')).sort();

describe('формат файлов', () => {
  it('разбирает хороший файл', () => {
    const m = parseMaze(
      '; комментарий\nname: Тест\ndifficulty: лёгкий\n---\n#####\n#S..#\n### #\n#   E\n#####\n---\n' +
        'заметки после схемы игнорируются: ### S E\n',
    );
    expect(m.name).toBe('Тест');
    expect(m.difficulty).toBe('лёгкий');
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

  it('дополняет короткие строки изгородью', () => {
    expect(parseMaze('---\n#####\n#S  E\n###\n').grid[2]).toBe('#####');
  });

  it('читает файлы в кодировке Windows-1251', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('name: '), 0xd1, 0xe0, 0xe4,   // «Сад»
      ...new TextEncoder().encode('\n---\n###\n#S#\n#E#\n'),
    ]);
    expect(loadMazeFromBytes(bytes, 'old.txt').name).toBe('Сад');
  });

  it.each([
    ['name: x\n#####\n', 'после строки ---', 2],
    ['name: x\n', 'не найдена строка ---', undefined],
    ['---\n#####\n#S#X#\n#####\n', 'неизвестный символ «X»', 3],
    ['---\n#####\n#S#Ж#\n#####\n', 'неизвестный символ «Ж» в позиции 4', 3],
    ['---\n#####\n# # #\n##E##\n', 'нет старта', undefined],
    ['---\n#####\n#S#S#\n##E##\n', 'второй старт', 3],
    ['---\n#####\n#S  #\n#####\n', 'нет выхода', undefined],
    ['---\n#####\n#S E#\n#####\n', 'должен быть в наружной изгороди', 3],
    ['---\n#####\n#S   \n##E##\n', 'нельзя дойти', undefined],   // хвостовые пробелы срезаются → изгородь
    ['---\n## ##\n#S  #\n##E##\n', 'дыра в наружной изгороди', 2],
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
    // Эталоны: 206 / 178 / 550 м при клетке 2 м (103 / 89 / 275 шагов).
    expect(shortestPathLength(loadBundled('01-rozariy.txt'))).toBe(103);
    expect(shortestPathLength(loadBundled('02-tisovaya-alleya.txt'))).toBe(89);
    expect(shortestPathLength(loadBundled('03-korolevskiy.txt'))).toBe(275);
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
    expect(hashString('01-rozariy.txt')).toBe(hashString('01-rozariy.txt'));
    expect(hashString('01-rozariy.txt')).not.toBe(hashString('02-tisovaya-alleya.txt'));
  });
});

describe('столкновения', () => {
  const T = 2;
  const R = 0.3;
  // Сплошная стена gx=1 (x от 2 до 4) и отдельный куст в клетке (3, 0): x 6..8, z 0..2.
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
  it('выталкивает из угла куста', () => {
    const p = moveCircle(5.5, 2.5, 0.4, -0.4, R, isSolid, T);
    expect(Math.hypot(p.x - 6, p.z - 2)).toBeGreaterThanOrEqual(R - 1e-4);
  });
  it('столбик выталкивает игрока', () => {
    const p = pushFromCircles(1.1, 1, R, [{ x: 1, z: 1, r: 0.05 }]);
    expect(p.x).toBeCloseTo(1 + R + 0.05);
    expect(p.z).toBeCloseTo(1);
  });
});

describe('подсказки', () => {
  // Т-развилка в (3,1): налево тупик, направо — выход, вниз — старт.
  const T_MAZE = '---\n#######\n#     E\n### ###\n###S###\n#######\n';

  it('реестр генераторов задач возвращает умножение по умолчанию', () => {
    expect(TASK_GENERATORS.has('multiplication')).toBe(true);
    expect(getTaskGenerator()).toBe(multiplicationTasks);
    expect(getTaskGenerator('unknown')).toBe(multiplicationTasks);
  });

  it('на Т-развилке правильная стрелка ведёт к выходу', () => {
    const m = parseMaze(T_MAZE);
    expect(findJunctions(m)).toEqual([cell(3, 1)]);
    const [h, ...rest] = createJunctionHints(m, multiplicationTasks, seededRandom(1));
    expect(rest).toHaveLength(0);
    expect(h.facing).toEqual(NORTH);   // висит на стене напротив прихода
    expect(h.onPost).toBe(false);
    expect(h.arrows).toHaveLength(3);
    const correct = h.arrows.filter((a) => a.correct);
    expect(correct).toHaveLength(1);
    expect(correct[0].direction).toEqual(EAST);
    expect(correct[0].label).toBe(h.task.answer);
    expect(new Set(h.arrows.map((a) => a.label)).size).toBe(3);
  });

  it('на перекрёстке без стен листок на столбике с четырьмя стрелками', () => {
    const m = parseMaze('---\n#######\n### ###\n### ###\n#S    E\n### ###\n### ###\n#######\n');
    const [h] = createJunctionHints(m, multiplicationTasks, seededRandom(3));
    expect(h.onPost).toBe(true);
    expect(h.arrows).toHaveLength(4);
    expect(h.arrows.find((a) => a.correct)!.direction).toEqual(EAST);
  });

  it('относительные направления', () => {
    expect(toRelative(NORTH, WEST)).toBe('left');
    expect(toRelative(NORTH, EAST)).toBe('right');
    expect(toRelative(NORTH, SOUTH)).toBe('back');
    expect(toRelative(EAST, NORTH)).toBe('left');
    expect(toRelative(WEST, NORTH)).toBe('right');
  });

  it('неправильные ответы различны и не совпадают с правильным', () => {
    const rand = seededRandom(5);
    for (let i = 0; i < 500; i++) {
      const t = multiplicationTasks.make(rand, 3);
      expect(t.wrong).toHaveLength(3);
      expect(t.wrong).not.toContain(t.answer);
      expect(new Set(t.wrong).size).toBe(3);
      for (const v of t.wrong) expect(v).toBeGreaterThan(0);
    }
  });

  it('в каждом лабиринте правильные стрелки ведут к выходу', () => {
    for (const f of bundled()) {
      const m = loadBundled(f);
      const dist = distanceToExit(m);
      const hints = createJunctionHints(m, multiplicationTasks, seededRandom(2));
      expect(hints.length).toBeGreaterThan(0);
      for (const h of hints) {
        const correct = h.arrows.find((a) => a.correct)!;
        expect(dist.get(cellKey(addCells(h.cell, correct.direction)))).toBe(dist.get(cellKey(h.cell))! - 1);
        if (h.onPost) expect(h.arrows).toHaveLength(4);
        else expect(m.isWalkableCell(addCells(h.cell, h.facing))).toBe(false);   // листок висит на изгороди
      }
    }
  });

  it('старт на поляне — схема поляны прямо перед игроком', () => {
    const m = loadBundled('03-korolevskiy.txt');
    const plazas = findPlazas(m);
    expect(plazas).toHaveLength(1);
    expect(plazas[0]).toHaveLength(25);   // поляна 5x5 вокруг старта
    const [h, ...rest] = createPlazaHints(m, multiplicationTasks, seededRandom(4));
    expect(rest).toHaveLength(0);
    expect(h.here).toEqual(m.start);
    expect(h.post).toEqual(addCells(m.start, startFacing(m)));
    expect(h.exits).toHaveLength(5);   // два на север, запад, восток, юг
    const dist = distanceToExit(m);
    const best = Math.min(...h.exits.map((e) => dist.get(cellKey(addCells(e.from, e.direction)))!));
    const correct = h.exits.filter((e) => e.correct);
    expect(correct).toHaveLength(1);
    expect(correct[0].label).toBe(h.task.answer);
    expect(dist.get(cellKey(addCells(correct[0].from, correct[0].direction)))).toBe(best);
    expect(new Set(h.exits.map((e) => e.label)).size).toBe(5);
    expect(findPlazas(loadBundled('01-rozariy.txt'))).toHaveLength(0);
    expect(findPlazas(loadBundled('02-tisovaya-alleya.txt'))).toHaveLength(0);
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

      const hintWalls = new Set<string>();
      for (const j of findJunctions(m)) {
        const w = chooseWall(m, j);
        if (w) hintWalls.add(`${cellKey(j)}:${cellKey(w)}`);
      }

      const seenCells = new Set<string>();
      for (const spot of spots) {
        const ck = cellKey(spot.cell);
        expect(seenCells.has(ck)).toBe(false);
        seenCells.add(ck);
        expect(m.isWalkableCell(spot.cell)).toBe(true);
        expect(m.tile(spot.cell.col, spot.cell.row)).not.toBe(EXIT);
        const wall = addCells(spot.cell, spot.facing);
        expect(m.isHedge(wall.col, wall.row)).toBe(true);
        expect(hintWalls.has(`${ck}:${cellKey(spot.facing)}`)).toBe(false);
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
      expect(m.isHedge(wall.col, wall.row)).toBe(true);
      expect(`${cellKey(s.cell)}:${cellKey(s.facing)}`).not.toBe(`${cellKey(j)}:${cellKey(jWall)}`);
    }
  });
});

describe('запертая раздвижная дверь выхода', () => {
  const SIMPLE = '---\n#####\n#S  E\n#####\n';

  it('изначально заперта и блокирует выход до ввода правильного ответа', () => {
    const m = parseMaze(SIMPLE);
    const mgr = new ExitDoorManager(m, multiplicationTasks, seededRandom(7), 2);
    expect(mgr.doors).toHaveLength(1);
    const [door] = mgr.doors;
    expect(door.state).toBe('locked');
    expect(door.openProgress).toBe(0);
    expect(mgr.isCellBlocked(door.cell.col, door.cell.row)).toBe(true);
    expect(mgr.isCellBlocked(m.start.col, m.start.row)).toBe(false);

    // Проверка дистанции активации ввода у внутренней грани выхода (x = 8, z = 3)
    const face = doorInnerFace(m, door.cell, 2);
    expect(face).toEqual({ x: 8, z: 3, nx: -1, nz: 0 });
    expect(mgr.activeDoorNear(face.x - DOOR_INTERACT_RADIUS - 0.5, face.z)).toBeUndefined();
    expect(mgr.activeDoorNear(face.x - 1.0, face.z)).toBe(door);

    // Неверный ответ сбрасывает ввод, дверь остаётся запертой
    const wrongAns = door.task.answer === 99 ? 88 : 99;
    for (const ch of String(wrongAns)) {
      expect(mgr.typeDigit(door, ch)).toBe('typed');
    }
    expect(mgr.backspace(door)).toBe(true);
    expect(door.input).toHaveLength(String(wrongAns).length - 1);
    expect(mgr.typeDigit(door, String(wrongAns).slice(-1))).toBe('typed');
    expect(mgr.submit(door)).toBe('wrong');
    expect(door.state).toBe('locked');
    expect(door.input).toBe('');
    expect(door.feedback).toBe('wrong');
    expect(mgr.isCellBlocked(door.cell.col, door.cell.row)).toBe(true);

    // Ввод правильного ответа запускает плавное открытие двери
    const digits = String(door.task.answer);
    for (let i = 0; i < digits.length - 1; i++) {
      expect(mgr.typeDigit(door, digits[i])).toBe('typed');
    }
    expect(mgr.typeDigit(door, digits[digits.length - 1])).toBe('unlocked');
    expect(door.state).toBe('opening');
    expect(door.feedback).toBe('correct');
    expect(mgr.activeDoorNear(face.x - 0.5, face.z)).toBeUndefined();

    // В середине открытия дверь ещё не пропускает, после открытия — свободна
    mgr.update(DOOR_OPEN_DURATION * 0.4);
    expect(door.state).toBe('opening');
    expect(mgr.isCellBlocked(door.cell.col, door.cell.row)).toBe(true);

    mgr.update(DOOR_OPEN_DURATION * 0.7);
    expect(door.state).toBe('open');
    expect(door.openProgress).toBe(1);
    expect(mgr.isCellBlocked(door.cell.col, door.cell.row)).toBe(false);
  });

  it('корректно определяет внутреннюю грань выхода на всех четырёх сторонах лабиринта', () => {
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

describe('портальные двери ускоренного прохода', () => {
  it('размещает порталы на длинных коридорах всех встроенных лабиринтов вперёд по кратчайшему пути', () => {
    for (const f of bundled()) {
      const m = loadBundled(f);
      const dist = distanceToExit(m);
      const specs = findPortalDoors(m);
      expect(specs).toEqual(findPortalDoors(m));   // детерминированность
      expect(specs.length).toBeGreaterThanOrEqual(2);

      const hintWalls = new Set<string>();
      for (const j of findJunctions(m)) {
        const w = chooseWall(m, j);
        if (w) hintWalls.add(`${cellKey(j)}:${cellKey(w)}`);
      }
      const wallMapCells = new Set(findWallMaps(m).map((s) => cellKey(s.cell)));

      for (const s of specs) {
        expect(m.isWalkableCell(s.entryCell)).toBe(true);
        expect(m.isWalkableCell(s.targetCell)).toBe(true);
        expect(m.tile(s.targetCell.col, s.targetCell.row)).not.toBe(EXIT);
        const wall = addCells(s.entryCell, s.facing);
        expect(m.isHedge(wall.col, wall.row)).toBe(true);
        expect(hintWalls.has(`${cellKey(s.entryCell)}:${cellKey(s.facing)}`)).toBe(false);
        expect(wallMapCells.has(cellKey(s.entryCell))).toBe(false);

        const dEntry = dist.get(cellKey(s.entryCell))!;
        const dTarget = dist.get(cellKey(s.targetCell))!;
        expect(dEntry - dTarget).toBe(s.skipSteps);
        expect(s.skipSteps).toBeGreaterThanOrEqual(MIN_PORTAL_SKIP);

        // Направление взгляда после телепорта ведёт на шаг ближе к выходу
        const nextAfter = addCells(s.targetCell, s.targetFacing);
        expect(dist.get(cellKey(nextAfter))).toBe(dTarget - 1);
      }

      // Между выходом одной трубы и входом следующей всегда есть пеший участок
      const path = shortestPath(m)!;
      const idxOf = (c: { col: number; row: number }) => path.findIndex((p) => cellKey(p) === cellKey(c));
      for (let i = 1; i < specs.length; i++) {
        const prevTargetIdx = idxOf(specs[i - 1].targetCell);
        const nextEntryIdx = idxOf(specs[i].entryCell);
        expect(nextEntryIdx - prevTargetIdx).toBeGreaterThanOrEqual(MIN_GAP_BETWEEN_PORTALS);
      }
      for (const a of specs) {
        for (const b of specs) {
          expect(Math.hypot(a.targetCell.col - b.entryCell.col, a.targetCell.row - b.entryCell.row))
            .toBeGreaterThanOrEqual(2.5);
        }
      }
    }
  });

  it('отпирается кодом, срабатывает при входе в открытый портал и ставит паузу от повтора', () => {
    const m = loadBundled('01-rozariy.txt');
    const mgr = new PortalDoorManager(m, multiplicationTasks, seededRandom(11), 2);
    expect(mgr.doors.length).toBeGreaterThanOrEqual(1);
    const [portal] = mgr.doors;
    const face = portalWallFace(portal, 2);

    // Пока заперт — телепорт не срабатывает, но ввод активируется рядом
    const nearX = face.x + face.nx * 0.5;
    const nearZ = face.z + face.nz * 0.5;
    expect(mgr.activeDoorNear(nearX, nearZ)).toBe(portal);
    expect(mgr.checkTeleport(nearX, nearZ)).toBeUndefined();

    // Вводим правильный ответ
    const digits = String(portal.task.answer);
    for (let i = 0; i < digits.length - 1; i++) expect(mgr.typeDigit(portal, digits[i])).toBe('typed');
    expect(mgr.typeDigit(portal, digits[digits.length - 1])).toBe('unlocked');

    // До завершения открытия телепорт не срабатывает, после — срабатывает один раз и ждёт паузу
    mgr.update(DOOR_OPEN_DURATION * 0.4);
    expect(mgr.checkTeleport(nearX, nearZ)).toBeUndefined();

    mgr.update(DOOR_OPEN_DURATION * 0.7);
    expect(mgr.checkTeleport(nearX, nearZ)).toBe(portal);
    expect(mgr.checkTeleport(nearX, nearZ)).toBeUndefined();   // cooldown активен

    mgr.update(PORTAL_COOLDOWN + 0.05);
    expect(mgr.checkTeleport(nearX, nearZ)).toBe(portal);
  });

  it('не создаёт порталов в коротком лабиринте без длинных коридоров', () => {
    const m = parseMaze('---\n#######\n#S    E\n#######\n');
    expect(findPortalDoors(m)).toHaveLength(0);
  });
});
