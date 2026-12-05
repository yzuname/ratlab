// Декорации и подсказки: таблички «ШЛЮЗ · ВЫХОД», стойки и карточки эксперимента на скотче,
// а также 3D-кусочек сыра на блюдце прямо за выходом — награда для умной крысы.

import * as THREE from 'three';

import type { Circle } from '../../core/collision.ts';
import { createJunctionHints, createPlazaHints, type TaskGenerator } from '../../core/hints.ts';
import type { Cell, Maze } from '../../core/maze.ts';
import { DEG, TILE as T } from '../config.ts';
import { EXIT_ARCH_BOTTOM } from './cardboard.ts';
import { dir3, rightOf, tileCenter3 } from './coords.ts';
import { MeshBuilder, addBox, normalizeQuadUVs, v3, type V3 } from './meshBuilder.ts';
import { exitSign, junctionPaper, plazaPaper } from './paper.ts';

// Размеры и высота карточек подобраны под уровень глаз крысы (EYE_HEIGHT = 0.82).
const PAPER_W = 0.54;
const PAPER_H = 0.70;
const BOARD_MARGIN = 0.028;
const BOARD_DEPTH = 0.016;
const PAPER_HEIGHT = 0.96;

export interface Disposable {
  dispose(): void;
}

export interface PropsResult {
  meshes: THREE.Object3D[];
  posts: Circle[];
  owned: Disposable[];
}

export function buildExitSigns(maze: Maze, anisotropy: number): PropsResult {
  const texture = exitSign(anisotropy);
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.55,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0.28,
  });
  const mb = new MeshBuilder();
  for (const e of maze.exits) {
    const x0 = e.col * T;
    const z0 = e.row * T;
    const x1 = x0 + T;
    const z1 = z0 + T;
    const w = 1.45;
    const h = 0.50;
    const y = EXIT_ARCH_BOTTOM + 0.14;
    const off = 0.03;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    // Табличка наклеена на внутреннюю сторону картонной перемычки шлюза, лицом в лабиринт.
    const [origin, u] = e.row === 0 ? [v3(cx - w / 2, y, z1 + off), v3(w, 0, 0)]
      : e.row === maze.height - 1 ? [v3(cx + w / 2, y, z0 - off), v3(-w, 0, 0)]
        : e.col === 0 ? [v3(x1 + off, y, cz + w / 2), v3(0, 0, -w)]
          : [v3(x0 - off, y, cz - w / 2), v3(0, 0, w)];
    mb.rect(origin, u, v3(0, h, 0), 1);
  }
  const geometry = mb.build();
  normalizeQuadUVs(geometry);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return { meshes: [mesh], posts: [], owned: [geometry, material, texture] };
}

/** 3D-кусочек сыра с дырками на лабораторном блюдце снаружи каждого выхода. */
export function buildCheeseRewards(maze: Maze): PropsResult {
  const meshes: THREE.Object3D[] = [];
  const owned: Disposable[] = [];

  // Треугольный ломоть сыра через ExtrudeGeometry
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.32);
  shape.lineTo(0.62, 0.0);
  shape.lineTo(-0.55, 0.36);
  shape.closePath();

  const cheeseGeom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  });
  cheeseGeom.rotateX(-Math.PI / 2);

  const cheeseMat = new THREE.MeshStandardMaterial({
    color: 0xffd23f,
    emissive: 0x5c3d00,
    emissiveIntensity: 0.16,
    roughness: 0.55,
  });
  const holeGeom = new THREE.SphereGeometry(0.085, 12, 10);
  const holeMat = new THREE.MeshStandardMaterial({ color: 0xc98c16, roughness: 0.85 });

  const dishGeom = new THREE.CylinderGeometry(0.95, 0.82, 0.07, 24);
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.25, metalness: 0.05 });

  owned.push(cheeseGeom, cheeseMat, holeGeom, holeMat, dishGeom, dishMat);

  for (const e of maze.exits) {
    const center = tileCenter3(e);
    const out = e.row === 0 ? v3(0, 0, -1)
      : e.row === maze.height - 1 ? v3(0, 0, 1)
        : e.col === 0 ? v3(-1, 0, 0)
          : v3(1, 0, 0);

    const reward = new THREE.Group();
    reward.position.copy(center).addScaledVector(out, T * 1.45);
    reward.rotation.y = Math.atan2(out.x, out.z) + 0.35;

    const dish = new THREE.Mesh(dishGeom, dishMat);
    dish.position.y = 0.035;
    dish.receiveShadow = true;
    reward.add(dish);

    const wedge = new THREE.Mesh(cheeseGeom, cheeseMat);
    wedge.position.y = 0.07;
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    reward.add(wedge);

    // Сырные дырочки на боковых и верхней гранях
    const holes: [number, number, number, number][] = [
      [-0.22, 0.52, -0.04, 1.0],
      [0.14, 0.52, 0.06, 0.8],
      [-0.36, 0.28, 0.29, 0.95],
      [0.02, 0.24, 0.19, 0.75],
      [-0.18, 0.28, -0.22, 0.9],
    ];
    for (const [hx, hy, hz, hs] of holes) {
      const h = new THREE.Mesh(holeGeom, holeMat);
      h.position.set(hx, hy, hz);
      h.scale.setScalar(hs);
      reward.add(h);
    }

    meshes.push(reward);
  }

  return { meshes, posts: [], owned };
}

/** Тонкая подложка-картонка на стене для карточки эксперимента (без «лохматых» отступов). */
function placeOnWall(boards: MeshBuilder, c: Cell, facing: Cell): V3 {
  const toWall = dir3(facing);
  const normal = toWall.clone().negate();
  const side = rightOf(facing);
  const bw = PAPER_W / 2 + BOARD_MARGIN;
  const bh = PAPER_H / 2 + BOARD_MARGIN;
  const face = tileCenter3(c).addScaledVector(toWall, T / 2);
  const front = face.clone().addScaledVector(normal, 0.008 + BOARD_DEPTH).setY(PAPER_HEIGHT);
  addBox(boards, front.clone().addScaledVector(normal, -BOARD_DEPTH / 2), side, normal, bw, bh, BOARD_DEPTH / 2);
  return front;
}

/** Компактная лабораторная стойка для перекрёстка или ангара, на уровне глаз крысы. */
function placeStand(boards: MeshBuilder, posts: Circle[], foot: V3, normal: V3): V3 {
  const side = new THREE.Vector3().crossVectors(normal.clone().negate(), v3(0, 1, 0)).normalize();
  const bw = PAPER_W / 2 + BOARD_MARGIN;
  const bh = PAPER_H / 2 + BOARD_MARGIN;
  const front = foot.clone().setY(PAPER_HEIGHT);
  const postCenter = foot.clone().addScaledVector(normal, -(BOARD_DEPTH + 0.03));
  // Устойчивое основание и тонкая ножка-держатель
  addBox(boards, postCenter.clone().setY(0.03), side, normal, 0.14, 0.03, 0.11, [0.75, 0.80, 0.86]);
  addBox(boards, postCenter.clone().setY(PAPER_HEIGHT * 0.52), side, normal, 0.03, PAPER_HEIGHT * 0.52, 0.03, [0.82, 0.86, 0.90]);
  posts.push({ x: postCenter.x, z: postCenter.z, r: 0.06 });
  addBox(boards, front.clone().addScaledVector(normal, -BOARD_DEPTH / 2), side, normal, bw, bh, BOARD_DEPTH / 2);
  return front;
}

export function buildHints(
  maze: Maze,
  standMaterial: THREE.Material,
  anisotropy: number,
  tasks: TaskGenerator,
  rand: () => number,
): PropsResult {
  const boards = new MeshBuilder();
  const meshes: THREE.Object3D[] = [];
  const posts: Circle[] = [];
  const owned: Disposable[] = [];
  const paperGeometry = new THREE.PlaneGeometry(PAPER_W, PAPER_H);
  let paperUsed = false;

  const addPaper = (boardFront: V3, normal: V3, texture: THREE.CanvasTexture) => {
    paperUsed = true;
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.82,
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.14,
    });
    const mesh = new THREE.Mesh(paperGeometry, material);
    mesh.position.copy(boardFront).addScaledVector(normal, 0.004);
    mesh.lookAt(mesh.position.clone().add(normal));
    mesh.rotateZ((rand() - 0.5) * 4.5 * DEG);
    mesh.receiveShadow = true;
    meshes.push(mesh);
    owned.push(material, texture);
  };

  for (const hint of createJunctionHints(maze, tasks, rand)) {
    const normal = dir3(hint.facing).negate();
    const front = hint.onPost
      ? placeStand(
        boards,
        posts,
        tileCenter3(hint.cell).addScaledVector(dir3(hint.facing), 0.62).addScaledVector(rightOf(hint.facing), -0.55),
        normal,
      )
      : placeOnWall(boards, hint.cell, hint.facing);
    addPaper(front, normal, junctionPaper(hint, anisotropy));
  }

  for (const hint of createPlazaHints(maze, tasks, rand)) {
    const foot = tileCenter3(hint.post).addScaledVector(rightOf(hint.facing), 0.52);
    const normal = dir3(hint.facing).negate();
    addPaper(placeStand(boards, posts, foot, normal), normal, plazaPaper(hint, anisotropy));
  }

  if (paperUsed) owned.push(paperGeometry);
  else paperGeometry.dispose();

  if (boards.count > 0) {
    const boardGeom = boards.build();
    const boardMesh = new THREE.Mesh(boardGeom, standMaterial);
    boardMesh.castShadow = true;
    boardMesh.receiveShadow = true;
    meshes.push(boardMesh);
    owned.push(boardGeom);
  }
  return { meshes, posts, owned };
}
