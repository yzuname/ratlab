// Геометрия стен из гофрированного картона с разными оттенками упаковочных коробок,
// лёгкой «ручной» неровностью кромки и картонными перемычками-шлюзами над выходами.

import * as THREE from 'three';

import type { Maze } from '../../core/maze.ts';
import { TILE as T, WALL_HEIGHT as WH } from '../config.ts';
import { MeshBuilder, v3, type RGB, type V3 } from './meshBuilder.ts';
import { WALL_ATLAS_COLS, WALL_ATLAS_ROWS, WALL_VARIANT_COUNT } from './textures.ts';

// Разные оттенки упаковочного картона (лёгкие множители, чтобы мультяшная графика оставалась яркой).
const BOX_TINTS: readonly RGB[] = [
  [1.04, 1.00, 0.94],
  [0.95, 0.91, 0.86],
  [1.02, 0.95, 0.85],
  [0.91, 0.90, 0.88],
  [0.98, 0.92, 0.84],
  [1.06, 1.03, 0.98],
];

const ATLAS_EPS = 0.0025;
export const EXIT_ARCH_BOTTOM = 2.15;

/** Быстрый детерминированный хэш целых координат. */
function hashInt(a: number, b: number, c: number): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Лёгкая неровность верхнего среза картонной коробки по узлам сетки (без щелей на стыках). */
function topHeightAt(gx: number, gz: number): number {
  const h = (hashInt(gx, gz, 19) % 1000) / 1000;
  return WH + (h - 0.5) * 0.065;
}

/** Добавить вертикальную грань стены, отображённую на один из 8 тайлов атласа 4x2. */
function addAtlasWallFace(
  mb: MeshBuilder,
  p0: V3,
  p1: V3,
  yTop0: number,
  yTop1: number,
  variant: number,
  tint: RGB,
): void {
  const col = variant % WALL_ATLAS_COLS;
  const row = Math.floor(variant / WALL_ATLAS_COLS);
  const u0 = col / WALL_ATLAS_COLS + ATLAS_EPS;
  const u1 = (col + 1) / WALL_ATLAS_COLS - ATLAS_EPS;
  // CanvasTexture.flipY = true: верхняя строка атласа (row=0) лежит в v ∈ [0.5, 1.0].
  const v1 = 1 - row / WALL_ATLAS_ROWS - ATLAS_EPS;
  const v0 = 1 - (row + 1) / WALL_ATLAS_ROWS + ATLAS_EPS;

  const uVec = p1.clone().sub(p0);
  const vVec = v3(0, 1, 0);
  const n = new THREE.Vector3().crossVectors(uVec, vVec).normalize();

  // Две полосы по высоте: мягкая контактная тень у стола снизу, чистый цвет выше.
  const yMid0 = p0.y + (yTop0 - p0.y) * 0.35;
  const yMid1 = p1.y + (yTop1 - p1.y) * 0.35;
  const vMid = v0 + (v1 - v0) * 0.35;

  const botAO = 0.74;
  const midAO = 0.97;
  const topAO = 1.0;

  const b0 = mb.vertexRGB(p0, n, u0, v0, tint[0] * botAO, tint[1] * botAO, tint[2] * botAO);
  const b1 = mb.vertexRGB(p1, n, u1, v0, tint[0] * botAO, tint[1] * botAO, tint[2] * botAO);
  const m1 = mb.vertexRGB(v3(p1.x, yMid1, p1.z), n, u1, vMid, tint[0] * midAO, tint[1] * midAO, tint[2] * midAO);
  const m0 = mb.vertexRGB(v3(p0.x, yMid0, p0.z), n, u0, vMid, tint[0] * midAO, tint[1] * midAO, tint[2] * midAO);
  const t1 = mb.vertexRGB(v3(p1.x, yTop1, p1.z), n, u1, v1, tint[0] * topAO, tint[1] * topAO, tint[2] * topAO);
  const t0 = mb.vertexRGB(v3(p0.x, yTop0, p0.z), n, u0, v1, tint[0] * topAO, tint[1] * topAO, tint[2] * topAO);

  mb.quad(b0, b1, m1, m0);
  mb.quad(m0, m1, t1, t0);
}

/** Верхняя крышка одной картонной секции с учётом неровности углов. */
function addCardboardTop(
  mb: MeshBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  yNW: number,
  yNE: number,
  ySW: number,
  ySE: number,
  tint: RGB,
): void {
  const n = v3(0, 1, 0);
  const a = mb.vertexRGB(v3(x0, ySW, z1), n, 0, 0, tint[0], tint[1], tint[2]);
  const b = mb.vertexRGB(v3(x1, ySE, z1), n, 1, 0, tint[0], tint[1], tint[2]);
  const c = mb.vertexRGB(v3(x1, yNE, z0), n, 1, 1, tint[0], tint[1], tint[2]);
  const d = mb.vertexRGB(v3(x0, yNW, z0), n, 0, 1, tint[0], tint[1], tint[2]);
  mb.quad(a, b, c, d);
}

export interface CardboardGeometry {
  walls: THREE.BufferGeometry;
  tops: THREE.BufferGeometry;
}

export function buildCardboardWalls(maze: Maze): CardboardGeometry {
  const walls = new MeshBuilder();
  const tops = new MeshBuilder();

  for (let row = 0; row < maze.height; row++) {
    for (let col = 0; col < maze.width; col++) {
      if (!maze.isHedge(col, row)) continue;
      const x0 = col * T;
      const z0 = row * T;
      const x1 = x0 + T;
      const z1 = z0 + T;
      const yNW = topHeightAt(col, row);
      const yNE = topHeightAt(col + 1, row);
      const ySW = topHeightAt(col, row + 1);
      const ySE = topHeightAt(col + 1, row + 1);

      const cellTint = BOX_TINTS[hashInt(col, row, 7) % BOX_TINTS.length];
      addCardboardTop(tops, x0, z0, x1, z1, yNW, yNE, ySW, ySE, cellTint);

      const addSide = (sideIdx: number, p0: V3, p1: V3, yt0: number, yt1: number) => {
        const h = hashInt(col, row, 31 + sideIdx * 17);
        const variant = h % WALL_VARIANT_COUNT;
        const tint = BOX_TINTS[(h >>> 4) % BOX_TINTS.length];
        addAtlasWallFace(walls, p0, p1, yt0, yt1, variant, tint);
      };

      if (!maze.isHedge(col, row - 1)) addSide(0, v3(x1, 0, z0), v3(x0, 0, z0), yNE, yNW); // север
      if (!maze.isHedge(col, row + 1)) addSide(1, v3(x0, 0, z1), v3(x1, 0, z1), ySW, ySE); // юг
      if (!maze.isHedge(col + 1, row)) addSide(2, v3(x1, 0, z1), v3(x1, 0, z0), ySE, yNE); // восток
      if (!maze.isHedge(col - 1, row)) addSide(3, v3(x0, 0, z0), v3(x0, 0, z1), yNW, ySW); // запад
    }
  }

  // Картонные перемычки «шлюза» над выходами (из обычного гофрокартона со скотчем).
  for (const e of maze.exits) {
    const x0 = e.col * T;
    const z0 = e.row * T;
    const x1 = x0 + T;
    const z1 = z0 + T;
    const y0 = EXIT_ARCH_BOTTOM;
    const y1 = WH + 0.14;
    const up = v3(0, y1 - y0, 0);
    const tint: RGB = [1.02, 0.96, 0.88];
    tops.rectRGB(v3(x1, y0, z0), v3(x0 - x1, 0, 0), up, T, tint);
    tops.rectRGB(v3(x0, y0, z1), v3(x1 - x0, 0, 0), up, T, tint);
    tops.rectRGB(v3(x1, y0, z1), v3(0, 0, z0 - z1), up, T, tint);
    tops.rectRGB(v3(x0, y0, z0), v3(0, 0, z1 - z0), up, T, tint);
    tops.rectRGB(v3(x0, y1, z1), v3(x1 - x0, 0, 0), v3(0, 0, z0 - z1), T, tint);
    tops.rectRGB(v3(x0, y0, z0), v3(x1 - x0, 0, 0), v3(0, 0, z1 - z0), T, [0.78, 0.74, 0.68]);
  }

  return {
    walls: walls.build(),
    tops: tops.build(),
  };
}
