// Таблички «ШЛЮЗ · ВЫХОД», 3D-сыр за выходом и карточки-подсказки на стенах и стойках.

import * as THREE from 'three';

import type { Circle } from '../../core/collision.ts';
import { doorInnerFace } from '../../core/doors.ts';
import { createJunctionHints, createPlazaHints } from '../../core/hints.ts';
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

/** Ломоть сыра с дырками на лабораторном блюдце снаружи каждого выхода. */
export function buildCheese(maze: Maze): THREE.Group {
  const group = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.32);
  shape.lineTo(0.62, 0.0);
  shape.lineTo(-0.55, 0.36);
  shape.closePath();
  const cheeseGeom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.44, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.025, bevelThickness: 0.025,
  });
  cheeseGeom.rotateX(-Math.PI / 2);
  const cheeseMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x5c3d00, emissiveIntensity: 0.16, roughness: 0.55 });
  const holeGeom = new THREE.SphereGeometry(0.085, 12, 10);
  const holeMat = new THREE.MeshStandardMaterial({ color: 0xc98c16, roughness: 0.85 });
  const dishGeom = new THREE.CylinderGeometry(0.95, 0.82, 0.07, 24);
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.25, metalness: 0.05 });
  // Дырочки: x, y, z, масштаб.
  const holes = [
    [-0.22, 0.52, -0.04, 1.0], [0.14, 0.52, 0.06, 0.8], [-0.36, 0.28, 0.29, 0.95], [0.02, 0.24, 0.19, 0.75], [-0.18, 0.28, -0.22, 0.9],
  ];

  for (const e of maze.exits) {
    const out = dir3(maze.inward(e)).negate();
    const reward = new THREE.Group();
    reward.position.copy(tileCenter3(e)).addScaledVector(out, T * 1.45);
    reward.rotation.y = Math.atan2(out.x, out.z) + 0.35;
    reward.add(mesh(dishGeom, dishMat, 'receive', 0, 0.035), mesh(cheeseGeom, cheeseMat, 'both', 0, 0.07));
    for (const [x, y, z, scale] of holes) {
      const hole = mesh(holeGeom, holeMat, 'none', x, y, z);
      hole.scale.setScalar(scale);
      reward.add(hole);
    }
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
): { group: THREE.Group; stands: Circle[] } {
  const group = new THREE.Group();
  const boards = new MeshBuilder();
  const stands: Circle[] = [];
  const paperGeometry = new THREE.PlaneGeometry(CARD.w, CARD.h);

  const addCard = (front: V3, normal: V3, texture: THREE.CanvasTexture) => {
    const tilt = (rand() - 0.5) * 4.5 * DEG;
    group.add(posterMesh(paperGeometry, litMaterial(texture, 0.14, 0.82), front, normal, tilt));
  };

  for (const hint of createJunctionHints(maze, rand)) {
    const toWall = dir3(hint.facing);
    const normal = toWall.clone().negate();
    const front = hint.onStand
      ? addStand(boards, stands, tileCenter3(hint.cell).addScaledVector(toWall, 0.62).addScaledVector(rightOf(hint.facing), -0.55), normal)
      : addWallBoard(boards, CARD, hint.cell, hint.facing);
    addCard(front, normal, junctionPaper(hint, anisotropy));
  }
  for (const hint of createPlazaHints(maze, rand)) {
    const normal = dir3(hint.facing).negate();
    const foot = tileCenter3(hint.stand).addScaledVector(rightOf(hint.facing), 0.52);
    addCard(addStand(boards, stands, foot, normal), normal, plazaPaper(hint, anisotropy));
  }

  if (boards.count > 0) group.add(mesh(boards.build(), standMaterial, 'both'));
  return { group, stands };
}
