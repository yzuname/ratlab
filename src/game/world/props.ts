// Таблички «ВЫХОД К СЫРУ», 3D-сыр за выходом и карточки-подсказки на стенах и стойках.

import * as THREE from 'three';

import type { Circle } from '../../core/collision.ts';
import { doorInnerFace } from '../../core/doors.ts';
import { createJunctionHints, createPlazaHints, type TaskSource } from '../../core/hints.ts';
import type { Cell, Maze } from '../../core/maze.ts';
import { DEG, TILE as T } from '../config.ts';
import { EXIT_ARCH_BOTTOM } from './cardboard.ts';
import { dir3, rightOf, tileCenter3 } from './coords.ts';
import { MeshBuilder, addBox, normalizeQuadUVs, v3, type RGB, type V3 } from './meshBuilder.ts';
import { exitSign, junctionPaper, plazaPaper } from './paper.ts';
import { litMaterial, mesh } from './scene.ts';

/** Лист на тонкой картонке: размеры листа, высота центра над столом, поля и толщина подложки. */
export interface Poster {
  w: number;
  h: number;
  y: number;
  margin: number;
  depth: number;
  rgb?: RGB;
}

// Карточка — на уровне глаз крысы.
const CARD: Poster = { w: 0.54, h: 0.70, y: 0.96, margin: 0.028, depth: 0.016 };

/** Подложка лицом по нормали normal; front — центр её лицевой стороны. */
function addBoard(boards: MeshBuilder, p: Poster, front: V3, normal: V3): void {
  const side = new THREE.Vector3().crossVectors(v3(0, 1, 0), normal);
  const center = front.clone().addScaledVector(normal, -p.depth / 2);
  addBox(boards, center, side, normal, p.w / 2 + p.margin, p.h / 2 + p.margin, p.depth / 2, p.rgb);
}

/** Подложка на стене, на которую смотрят из клетки c в сторону facing. Возвращает центр её лицевой стороны. */
export function addWallBoard(boards: MeshBuilder, p: Poster, c: Cell, facing: Cell): V3 {
  const front = tileCenter3(c).addScaledVector(dir3(facing), T / 2 - 0.008 - p.depth).setY(p.y);
  addBoard(boards, p, front, dir3(facing).negate());
  return front;
}

/** Лист с текстурой поверх подложки, слегка наклонённый. */
export function posterMesh(geometry: THREE.BufferGeometry, material: THREE.Material, front: V3, normal: V3, tilt: number): THREE.Mesh {
  const m = mesh(geometry, material, 'receive');
  m.position.copy(front).addScaledVector(normal, 0.004);
  m.lookAt(m.position.clone().add(normal));
  m.rotateZ(tilt);
  return m;
}

/** Табличка на внутренней стороне картонной перемычки шлюза, лицом в лабиринт. */
export function buildExitSigns(maze: Maze, anisotropy: number): THREE.Mesh {
  const w = 1.45;
  const h = 0.50;
  const mb = new MeshBuilder();
  for (const e of maze.exits) {
    const face = doorInnerFace(maze, e, T);
    const normal = v3(face.nx, 0, face.nz);
    const along = new THREE.Vector3().crossVectors(v3(0, 1, 0), normal);
    const origin = v3(face.x, EXIT_ARCH_BOTTOM + 0.14, face.z).addScaledVector(normal, 0.03).addScaledVector(along, -w / 2);
    mb.rect(origin, along.multiplyScalar(w), v3(0, h, 0), 1);
  }
  const geometry = mb.build();
  normalizeQuadUVs(geometry);
  return mesh(geometry, litMaterial(exitSign(anisotropy), 0.28, 0.55), 'receive');
}

// Дырка в грани сыра: центр (u, v) в координатах грани, радиус и глубина лунки внутрь ломтя.
type CheeseHole = readonly [u: number, v: number, radius: number, depth: number];

const CHEESE_CURVE_SEGMENTS = 12; // ShapeGeometry удваивает сегменты для дуг и окружностей → 24
const CHEESE_ARC_SEGMENTS = CHEESE_CURVE_SEGMENTS * 2;
const CHEESE_BOWL_RINGS = 8;
const DISH_SEGMENTS = 48;
const DISH_FLOOR_Y = 0.064;

/** Керамическая тарелка с приподнятыми бортиками, синей внешней стенкой и каймой. */
function cheeseDishGeometry(): THREE.BufferGeometry {
  const OUTER = 0x2f5e84;
  const RIM = 0x1e4466;
  const STRIPE = 0x2c6088;
  const CREAM = 0xf7f3e8;
  const COVE = 0xe7e2d5;

  // Профиль вращения [радиус, высота, цвет] от центра дна снизу по наружной стенке, через бортик в центр сверху.
  const profile: readonly (readonly [number, number, number])[] = [
    [0.000, 0.014, OUTER],
    [0.580, 0.014, OUTER],
    [0.620, 0.000, OUTER],
    [0.695, 0.000, OUTER],
    [0.840, 0.036, OUTER],
    [0.975, 0.098, OUTER],
    [1.055, 0.148, OUTER],
    [1.062, 0.160, RIM],
    [1.045, 0.174, RIM],
    [1.005, 0.172, RIM],
    [0.998, 0.169, CREAM],
    [0.905, 0.136, CREAM],
    [0.848, 0.114, CREAM],
    [0.843, 0.112, STRIPE],
    [0.818, 0.101, STRIPE],
    [0.813, 0.099, CREAM],
    [0.760, 0.076, COVE],
    [0.715, DISH_FLOOR_Y, CREAM],
    [0.000, DISH_FLOOR_Y, CREAM],
  ];

  const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(points, DISH_SEGMENTS);
  const ringColors = profile.map(([, , hex]) => new THREE.Color(hex));
  const colors = new Float32Array((DISH_SEGMENTS + 1) * profile.length * 3);
  let k = 0;
  for (let i = 0; i <= DISH_SEGMENTS; i++) {
    for (const c of ringColors) {
      colors[k++] = c.r;
      colors[k++] = c.g;
      colors[k++] = c.b;
    }
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Вогнутые сферические лунки всех дырок одной грани (в плоскости XY, углубление вдоль -Z). */
function cheeseBowlsGeometry(holes: readonly CheeseHole[]): THREE.BufferGeometry {
  const segs = CHEESE_ARC_SEGMENTS;
  const rings = CHEESE_BOWL_RINGS;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (const [hu, hv, r, depth] of holes) {
    const base = positions.length / 3;
    for (let j = 0; j <= rings; j++) {
      const phi = (j / rings) * (Math.PI / 2);
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // Лёгкое затенение вглубь лунки (ambient occlusion) с тёплым оттенком сыра.
      const ao = 0.96 - 0.42 * Math.pow(sinP, 1.25);
      const cr = ao;
      const cg = ao * (1 - 0.08 * sinP);
      const cb = ao * (1 - 0.22 * sinP);

      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        positions.push(hu + r * cosP * cosT, hv + r * cosP * sinT, -depth * sinP);

        // Нормаль направлена внутрь полости (к открытому краю), чтобы свет читал лунку вогнутой.
        const nx = -(cosP * cosT) / r;
        const ny = -(cosP * sinT) / r;
        const nz = sinP / depth;
        const inv = 1 / Math.hypot(nx, ny, nz);
        normals.push(nx * inv, ny * inv, nz * inv);
        colors.push(cr, cg, cb);
      }
    }

    const stride = segs + 1;
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < segs; i++) {
        const a = base + j * stride + i;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c);
        if (j < rings - 1) indices.push(b, d, c);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Плоская грань сыра: прорези под дырки и пристыкованные к ним вогнутые лунки. */
function cheeseFaceGeometries(
  shape: THREE.Shape,
  holes: readonly CheeseHole[],
): { face: THREE.ShapeGeometry; bowls: THREE.BufferGeometry } {
  for (const [u, v, r] of holes) {
    const hole = new THREE.Path();
    hole.absarc(u, v, r, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return {
    face: new THREE.ShapeGeometry(shape, CHEESE_CURVE_SEGMENTS),
    bowls: cheeseBowlsGeometry(holes),
  };
}

/** Собрать меши одной грани сыра из готовых геометрий полотна и лунок. */
function cheeseFaceGroup(
  geoms: { face: THREE.ShapeGeometry; bowls: THREE.BufferGeometry },
  faceMat: THREE.Material,
  bowlMat: THREE.Material,
): THREE.Group {
  const face = new THREE.Group();
  face.add(mesh(geoms.face, faceMat, 'both'), mesh(geoms.bowls, bowlMat, 'receive'));
  return face;
}

/** Изогнутая задняя корка ломтя сырной головки радиуса R вокруг кончика (tipX, 0). */
function cheeseRindGeometry(tipX: number, radius: number, halfAngle: number, height: number): THREE.BufferGeometry {
  const segs = CHEESE_ARC_SEGMENTS;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const gamma = -halfAngle + (i / segs) * (2 * halfAngle);
    const cosG = Math.cos(gamma);
    const sinG = Math.sin(gamma);
    const x = tipX - radius * cosG;
    const z = radius * sinG;
    positions.push(x, 0, z, x, height, z);
    normals.push(-cosG, 0, sinG, -cosG, 0, sinG);
  }
  for (let i = 0; i < segs; i++) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    indices.push(b0, b1, t0, b1, t1, t0);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Ломоть сыра с настоящими вогнутыми дырками на лабораторном блюдце снаружи каждого выхода. */
export function buildCheese(maze: Maze): THREE.Group {
  const group = new THREE.Group();

  const tipX = 0.62;
  const radius = 1.22;
  const halfAngle = 0.30;
  const height = 0.48;

  const sectorShape = (): THREE.Shape => {
    const s = new THREE.Shape();
    s.moveTo(tipX, 0);
    s.lineTo(tipX - radius * Math.cos(halfAngle), radius * Math.sin(halfAngle));
    s.absarc(tipX, 0, radius, Math.PI - halfAngle, Math.PI + halfAngle, false);
    s.lineTo(tipX, 0);
    return s;
  };
  const rectShape = (): THREE.Shape => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(radius, 0);
    s.lineTo(radius, height);
    s.lineTo(0, height);
    s.closePath();
    return s;
  };

  // Дырки на верхней и обеих срезанных боковых гранях (глубина с запасом укладывается внутрь клина).
  const topHoles: readonly CheeseHole[] = [
    [-0.26, 0.05, 0.105, 0.082],
    [0.06, -0.04, 0.072, 0.058],
    [-0.34, -0.15, 0.068, 0.054],
    [0.28, 0.01, 0.045, 0.036],
  ];
  // Грань -Z обращена прямо к крысе при выходе из шлюза (u = 0 у кончика, u = radius у корки).
  const frontSideHoles: readonly CheeseHole[] = [
    [0.92, 0.29, 0.095, 0.074],
    [0.62, 0.15, 0.072, 0.058],
    [0.34, 0.26, 0.052, 0.042],
    [1.04, 0.11, 0.045, 0.036],
  ];
  // Противоположная боковая грань +Z (u = 0 у корки, u = radius у кончика).
  const farSideHoles: readonly CheeseHole[] = [
    [0.35, 0.27, 0.090, 0.070],
    [0.66, 0.16, 0.068, 0.054],
    [0.88, 0.31, 0.048, 0.038],
  ];

  const cheeseMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x5c3d00, emissiveIntensity: 0.16, roughness: 0.55 });
  const holeMat = new THREE.MeshStandardMaterial({ color: 0xebb028, emissive: 0x3b2100, emissiveIntensity: 0.12, roughness: 0.78, vertexColors: true });
  const rindMat = new THREE.MeshStandardMaterial({ color: 0xe8ac28, emissive: 0x4f3000, emissiveIntensity: 0.14, roughness: 0.68 });
  const dishGeom = cheeseDishGeometry();
  const dishMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.05 });

  const topGeoms = cheeseFaceGeometries(sectorShape(), topHoles);
  const frontGeoms = cheeseFaceGeometries(rectShape(), frontSideHoles);
  const farGeoms = cheeseFaceGeometries(rectShape(), farSideHoles);
  const bottomGeom = new THREE.ShapeGeometry(sectorShape(), CHEESE_CURVE_SEGMENTS);
  const rindGeom = cheeseRindGeometry(tipX, radius, halfAngle, height);

  for (const e of maze.exits) {
    const out = dir3(maze.inward(e)).negate();
    const reward = new THREE.Group();
    reward.position.copy(tileCenter3(e)).addScaledVector(out, T * 1.45);
    reward.rotation.y = Math.atan2(out.x, out.z) + 0.35;
    reward.add(mesh(dishGeom, dishMat, 'both'));

    const wedge = new THREE.Group();
    wedge.position.y = DISH_FLOOR_Y;

    const top = cheeseFaceGroup(topGeoms, cheeseMat, holeMat);
    top.position.y = height;
    top.rotation.x = -Math.PI / 2;

    const bottom = mesh(bottomGeom, cheeseMat, 'cast');
    bottom.rotation.x = Math.PI / 2;

    const frontSide = cheeseFaceGroup(frontGeoms, cheeseMat, holeMat);
    frontSide.position.set(tipX, 0, 0);
    frontSide.rotation.y = Math.PI - halfAngle;

    const farSide = cheeseFaceGroup(farGeoms, cheeseMat, holeMat);
    farSide.position.set(tipX - radius * Math.cos(halfAngle), 0, radius * Math.sin(halfAngle));
    farSide.rotation.y = halfAngle;

    wedge.add(top, bottom, frontSide, farSide, mesh(rindGeom, rindMat, 'both'));
    reward.add(wedge);
    group.add(reward);
  }
  return group;
}

/** Стойка с карточкой для перекрёстка или ангара; foot — точка на столе под лицевой стороной. */
function addStand(boards: MeshBuilder, stands: Circle[], foot: V3, normal: V3): V3 {
  const side = new THREE.Vector3().crossVectors(v3(0, 1, 0), normal);
  const front = foot.clone().setY(CARD.y);
  const leg = foot.clone().addScaledVector(normal, -(CARD.depth + 0.03));
  addBox(boards, leg.clone().setY(0.03), side, normal, 0.14, 0.03, 0.11, [0.75, 0.80, 0.86]);
  addBox(boards, leg.clone().setY(CARD.y * 0.52), side, normal, 0.03, CARD.y * 0.52, 0.03, [0.82, 0.86, 0.90]);
  stands.push({ x: leg.x, z: leg.z, r: 0.06 });
  addBoard(boards, CARD, front, normal);
  return front;
}

/** Карточки-подсказки: на стенах у развилок и на стойках на перекрёстках и в ангарах. */
export function buildHints(
  maze: Maze,
  standMaterial: THREE.Material,
  anisotropy: number,
  rand: () => number,
  nextTask?: TaskSource,
): { group: THREE.Group; stands: Circle[] } {
  const group = new THREE.Group();
  const boards = new MeshBuilder();
  const stands: Circle[] = [];
  const paperGeometry = new THREE.PlaneGeometry(CARD.w, CARD.h);

  const addCard = (front: V3, normal: V3, texture: THREE.CanvasTexture) => {
    const tilt = (rand() - 0.5) * 4.5 * DEG;
    group.add(posterMesh(paperGeometry, litMaterial(texture, 0.14, 0.82), front, normal, tilt));
  };

  for (const hint of createJunctionHints(maze, rand, nextTask)) {
    const toWall = dir3(hint.facing);
    const normal = toWall.clone().negate();
    const front = hint.onStand
      ? addStand(boards, stands, tileCenter3(hint.cell).addScaledVector(toWall, 0.62).addScaledVector(rightOf(hint.facing), -0.55), normal)
      : addWallBoard(boards, CARD, hint.cell, hint.facing);
    addCard(front, normal, junctionPaper(hint, anisotropy));
  }
  for (const hint of createPlazaHints(maze, rand, nextTask)) {
    const normal = dir3(hint.facing).negate();
    const foot = tileCenter3(hint.stand).addScaledVector(rightOf(hint.facing), 0.52);
    addCard(addStand(boards, stands, foot, normal), normal, plazaPaper(hint, anisotropy));
  }

  if (boards.count > 0) group.add(mesh(boards.build(), standMaterial, 'both'));
  return { group, stands };
}
