// Столешница под лабиринтом и вокруг него, кромка стола с ножками
// и гигантские настольные предметы лаборатории — для ощущения масштаба крысы.

import * as THREE from 'three';

import type { Maze } from '../../core/maze.ts';
import { TILE as T } from '../config.ts';
import { MeshBuilder, addBox, addGroundRect, v3 } from './meshBuilder.ts';
import { mesh } from './scene.ts';

const TABLE_UV = 2.0;
const TABLE_MARGIN = 18;
export const LAB_FLOOR_Y = -24;

export function buildTabletop(maze: Maze): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const step = T / 2;
  const nx = maze.width * 2;
  const nz = maze.height * 2;
  const up = v3(0, 1, 0);
  const wallAt = (x: number, z: number) => maze.isWall(Math.floor(x / T), Math.floor(z / T));

  // Под лабиринтом — сетка с шагом в полклетки: вершины у картонных стен затемнены.
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = i * step;
      const z = j * step;
      let walls = 0;
      for (const [ox, oz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
        walls += +wallAt(x + ox, z + oz);
      }
      const k = 1 - 0.08 * walls;
      mb.vertex(v3(x, 0, z), up, x / TABLE_UV, -z / TABLE_UV, [k, k, k]);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const d = a + nx + 1;
      mb.quad(a, d, d + 1, a + 1);
    }
  }

  // Продолжение столешницы вокруг лабиринта.
  const W = maze.width * T;
  const H = maze.height * T;
  const M = TABLE_MARGIN;
  addGroundRect(mb, -M, -M, W + M, 0, 0, TABLE_UV);
  addGroundRect(mb, -M, H, W + M, H + M, 0, TABLE_UV);
  addGroundRect(mb, -M, 0, 0, H, 0, TABLE_UV);
  addGroundRect(mb, W, 0, W + M, H, 0, TABLE_UV);

  return mb.build();
}

/** Кромка стола, ножки и гигантские предметы на столе вокруг лабиринта. */
export function buildTableSurroundings(maze: Maze): THREE.Group {
  const group = new THREE.Group();
  const W = maze.width * T;
  const H = maze.height * T;
  const x0 = -TABLE_MARGIN;
  const z0 = -TABLE_MARGIN;
  const x1 = W + TABLE_MARGIN;
  const z1 = H + TABLE_MARGIN;

  // Тёмная кромка столешницы и стальные ножки.
  const frame = new MeshBuilder();
  const trimH = 1.1;
  const up = v3(0, trimH, 0);
  const rim = [0.28, 0.33, 0.39] as const;
  frame.rect(v3(x0, -trimH, z1), v3(x1 - x0, 0, 0), up, 1, rim);
  frame.rect(v3(x1, -trimH, z0), v3(x0 - x1, 0, 0), up, 1, rim);
  frame.rect(v3(x1, -trimH, z1), v3(0, 0, z0 - z1), up, 1, rim);
  frame.rect(v3(x0, -trimH, z0), v3(0, 0, z1 - z0), up, 1, rim);
  const legH = -LAB_FLOOR_Y - trimH;
  const inset = 2.4;
  for (const [lx, lz] of [[x0 + inset, z0 + inset], [x1 - inset, z0 + inset], [x0 + inset, z1 - inset], [x1 - inset, z1 - inset]]) {
    addBox(frame, v3(lx, -trimH - legH / 2, lz), v3(1, 0, 0), v3(0, 0, 1), 0.75, legH / 2, 0.75, [0.42, 0.48, 0.54]);
  }
  const frameMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.25 });
  group.add(mesh(frame.build(), frameMat, 'receive'));

  const mat = (color: number, roughness: number, extra?: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const cyl = (top: number, bottom: number, h: number, segments = 24) => new THREE.CylinderGeometry(top, bottom, h, segments);

  /** Предмет в точке (x, z) стола; рядом с выходом не ставится, чтобы не загораживать сыр. */
  const place = (x: number, z: number, parts: () => THREE.Object3D[]) => {
    if (maze.exits.some((e) => Math.hypot(x - (e.col + 0.5) * T, z - (e.row + 0.5) * T) <= 10)) return;
    const item = new THREE.Group();
    item.position.set(x, 0, z);
    item.add(...parts());
    group.add(item);
  };

  // Рулон упаковочного скотча, которым склеивали лабиринт.
  place(-8.5, H * 0.28, () => [
    mesh(cyl(4.2, 4.2, 3.6, 28), mat(0xb98245, 0.35, { metalness: 0.05 }), 'both', 0, 1.8),
    mesh(cyl(2.8, 2.8, 3.7), mat(0xeadbc4, 0.85), 'none', 0, 1.85),
    mesh(cyl(2.45, 2.45, 3.75), mat(0x3b2c1e, 0.95), 'none', 0, 1.86),
  ]);

  // Колба с бирюзовым раствором — видна поверх стен.
  place(W + 9.5, H * 0.32, () => {
    const liquid = mat(0x38d9c8, 0.25, { emissive: 0x16686b, emissiveIntensity: 0.35 });
    const glass = mat(0xdff6ff, 0.12, { transparent: true, opacity: 0.38, metalness: 0.1 });
    return [
      mesh(cyl(3.2, 4.4, 5.2), liquid, 'none', 0, 2.7),
      mesh(cyl(1.7, 4.7, 11.5), glass, 'none', 0, 5.75),
      mesh(cyl(1.85, 1.75, 3.6, 20), glass, 'none', 0, 13),
    ];
  });

  // Кружка экспериментатора за северной стеной.
  place(W * 0.35, -10.5, () => {
    const ceramic = mat(0xf0ede6, 0.35);
    const handle = mesh(new THREE.TorusGeometry(2.1, 0.48, 12, 20, Math.PI), ceramic, 'none', 3.4, 4.5);
    handle.rotation.z = -Math.PI / 2;
    return [
      mesh(cyl(3.5, 3.3, 8.6), ceramic, 'cast', 0, 4.3),
      mesh(cyl(3.54, 3.5, 1.8), mat(0x3d8ca8, 0.4), 'none', 0, 5.6),
      handle,
    ];
  });

  // Лабораторный журнал и карандаш с южной стороны.
  place(W * 0.65, H + 9.5, () => {
    const cover = mesh(new THREE.BoxGeometry(11, 1.4, 8), mat(0x365b78, 0.78), 'both', 0, 0.7);
    cover.rotation.y = 0.18;
    const pages = mesh(new THREE.BoxGeometry(10.4, 0.9, 7.4), mat(0xf6f3ea, 0.9), 'both', 0.1, 1.6, 0.1);
    pages.rotation.y = 0.14;
    const pencil = mesh(cyl(0.42, 0.42, 13, 6), mat(0xf4b942, 0.6), 'both', -2.5, 2.45, -0.5);
    pencil.rotation.set(0, 0.45, Math.PI / 2);
    return [cover, pages, pencil];
  });

  return group;
}
