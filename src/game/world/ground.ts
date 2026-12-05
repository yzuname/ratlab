// Поверхность лабораторного стола (внутри и вокруг лабиринта), кромка стола с ножками
// и гигантские настольные предметы лаборатории снаружи макета для ощущения масштаба крысы.

import * as THREE from 'three';

import type { Maze } from '../../core/maze.ts';
import { TILE as T } from '../config.ts';
import { MeshBuilder, addBox, addGroundRect, v3 } from './meshBuilder.ts';
import type { Disposable } from './props.ts';

const TABLE_UV = 2.0;
export const TABLE_MARGIN = 18;
export const LAB_FLOOR_Y = -24;

export function buildTabletop(maze: Maze): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const step = T / 2;
  const nx = maze.width * 2;
  const nz = maze.height * 2;
  const up = v3(0, 1, 0);
  const solidAt = (x: number, z: number) => maze.isHedge(Math.floor(x / T), Math.floor(z / T));

  // Внутренняя часть стола под лабиринтом: мягкое затемнение в местах стыка с картонными стенами.
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = i * step;
      const z = j * step;
      let solid = 0;
      for (const [ox, oz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
        solid += +solidAt(x + ox, z + oz);
      }
      mb.vertex(v3(x, 0, z), up, x / TABLE_UV, -z / TABLE_UV, 1 - 0.08 * solid);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const d = a + nx + 1;
      const c = d + 1;
      mb.quad(a, d, c, b);
    }
  }

  // Продолжение столешницы вокруг макета лабиринта.
  const W = maze.width * T;
  const H = maze.height * T;
  const M = TABLE_MARGIN;
  addGroundRect(mb, -M, -M, W + M, 0, 0, TABLE_UV);
  addGroundRect(mb, -M, H, W + M, H + M, 0, TABLE_UV);
  addGroundRect(mb, -M, 0, 0, H, 0, TABLE_UV);
  addGroundRect(mb, W, 0, W + M, H, 0, TABLE_UV);

  return mb.build();
}

export interface TableDetails {
  meshes: THREE.Object3D[];
  owned: Disposable[];
}

/** Кромка лабораторного стола, металлические ножки и гигантские предметы на столе вокруг лабиринта. */
export function buildTableAndLabProps(maze: Maze): TableDetails {
  const meshes: THREE.Object3D[] = [];
  const owned: Disposable[] = [];
  const W = maze.width * T;
  const H = maze.height * T;
  const M = TABLE_MARGIN;

  // 1. Тёмная защитная кромка столешницы и стальные ножки стола.
  const frameMb = new MeshBuilder();
  const trimH = 1.1;
  const x0 = -M;
  const z0 = -M;
  const x1 = W + M;
  const z1 = H + M;
  const rimCol = [0.28, 0.33, 0.39] as const;
  frameMb.rectRGB(v3(x0, -trimH, z1), v3(x1 - x0, 0, 0), v3(0, trimH, 0), 1, rimCol);
  frameMb.rectRGB(v3(x1, -trimH, z0), v3(x0 - x1, 0, 0), v3(0, trimH, 0), 1, rimCol);
  frameMb.rectRGB(v3(x1, -trimH, z1), v3(0, 0, z0 - z1), v3(0, trimH, 0), 1, rimCol);
  frameMb.rectRGB(v3(x0, -trimH, z0), v3(0, 0, z1 - z0), v3(0, trimH, 0), 1, rimCol);

  const legH = -LAB_FLOOR_Y - trimH;
  const legY = -trimH - legH / 2;
  const legInset = 2.4;
  for (const [lx, lz] of [
    [x0 + legInset, z0 + legInset],
    [x1 - legInset, z0 + legInset],
    [x0 + legInset, z1 - legInset],
    [x1 - legInset, z1 - legInset],
  ]) {
    addBox(frameMb, v3(lx, legY, lz), v3(1, 0, 0), v3(0, 0, 1), 0.75, legH / 2, 0.75, [0.42, 0.48, 0.54]);
  }
  const frameGeom = frameMb.build();
  const frameMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.25 });
  const frameMesh = new THREE.Mesh(frameGeom, frameMat);
  frameMesh.receiveShadow = true;
  meshes.push(frameMesh);
  owned.push(frameGeom, frameMat);

  // Проверка, чтобы гигантские предметы не мешали зоне выхода.
  const farFromExits = (px: number, pz: number) =>
    maze.exits.every((e) => Math.hypot(px - (e.col + 0.5) * T, pz - (e.row + 0.5) * T) > 10);

  const addSimple = (geom: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    meshes.push(m);
    owned.push(geom, mat);
    return m;
  };

  // 2. Гигантский рулон упаковочного скотча (им склеивали лабиринт!) на столе сбоку.
  const tapeX = -8.5;
  const tapeZ = H * 0.28;
  if (farFromExits(tapeX, tapeZ)) {
    const tapeGroup = new THREE.Group();
    tapeGroup.position.set(tapeX, 0, tapeZ);
    const outerGeom = new THREE.CylinderGeometry(4.2, 4.2, 3.6, 28, 1, false);
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xb98245, roughness: 0.35, metalness: 0.05 });
    const outer = new THREE.Mesh(outerGeom, tapeMat);
    outer.position.y = 1.8;
    outer.castShadow = true;
    outer.receiveShadow = true;

    const coreGeom = new THREE.CylinderGeometry(2.8, 2.8, 3.7, 24);
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xeadbc4, roughness: 0.85 });
    const core = new THREE.Mesh(coreGeom, coreMat);
    core.position.y = 1.85;

    const holeGeom = new THREE.CylinderGeometry(2.45, 2.45, 3.75, 24);
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.95 });
    const hole = new THREE.Mesh(holeGeom, holeMat);
    hole.position.y = 1.86;

    tapeGroup.add(outer, core, hole);
    meshes.push(tapeGroup);
    owned.push(outerGeom, tapeMat, coreGeom, coreMat, holeGeom, holeMat);
  }

  // 3. Гигантская лабораторная колба с бирюзовым раствором (видна поверх стен!).
  const flaskX = W + 9.5;
  const flaskZ = H * 0.32;
  if (farFromExits(flaskX, flaskZ)) {
    const flaskGroup = new THREE.Group();
    flaskGroup.position.set(flaskX, 0, flaskZ);
    const liqGeom = new THREE.CylinderGeometry(3.2, 4.4, 5.2, 24);
    const liqMat = new THREE.MeshStandardMaterial({
      color: 0x38d9c8,
      emissive: 0x16686b,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const liq = new THREE.Mesh(liqGeom, liqMat);
    liq.position.y = 2.7;

    const glassGeom = new THREE.CylinderGeometry(1.7, 4.7, 11.5, 24);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.38,
      roughness: 0.12,
      metalness: 0.1,
    });
    const glass = new THREE.Mesh(glassGeom, glassMat);
    glass.position.y = 5.75;

    const neckGeom = new THREE.CylinderGeometry(1.85, 1.75, 3.6, 20);
    const neck = new THREE.Mesh(neckGeom, glassMat);
    neck.position.y = 13.0;

    flaskGroup.add(liq, glass, neck);
    meshes.push(flaskGroup);
    owned.push(liqGeom, liqMat, glassGeom, glassMat, neckGeom);
  }

  // 4. Гигантская кружка экспериментатора за северной стеной.
  const mugX = W * 0.35;
  const mugZ = -10.5;
  if (farFromExits(mugX, mugZ)) {
    const mugGroup = new THREE.Group();
    mugGroup.position.set(mugX, 0, mugZ);
    const bodyGeom = new THREE.CylinderGeometry(3.5, 3.3, 8.6, 24);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.35 });
    const body = new THREE.Mesh(bodyGeom, bodyMat);
    body.position.y = 4.3;
    body.castShadow = true;

    const stripeGeom = new THREE.CylinderGeometry(3.54, 3.5, 1.8, 24);
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x3d8ca8, roughness: 0.4 });
    const stripe = new THREE.Mesh(stripeGeom, stripeMat);
    stripe.position.y = 5.6;

    const handleGeom = new THREE.TorusGeometry(2.1, 0.48, 12, 20, Math.PI);
    const handle = new THREE.Mesh(handleGeom, bodyMat);
    handle.position.set(3.4, 4.5, 0);
    handle.rotation.z = -Math.PI / 2;

    mugGroup.add(body, stripe, handle);
    meshes.push(mugGroup);
    owned.push(bodyGeom, bodyMat, stripeGeom, stripeMat, handleGeom);
  }

  // 5. Гигантский лабораторный журнал/папка и карандаш с южной стороны.
  const bookX = W * 0.65;
  const bookZ = H + 9.5;
  if (farFromExits(bookX, bookZ)) {
    addSimple(
      new THREE.BoxGeometry(11, 1.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x365b78, roughness: 0.78 }),
      bookX,
      0.7,
      bookZ,
      0.18,
    );
    addSimple(
      new THREE.BoxGeometry(10.4, 0.9, 7.4),
      new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.9 }),
      bookX + 0.1,
      1.6,
      bookZ + 0.1,
      0.14,
    );
    const pencil = addSimple(
      new THREE.CylinderGeometry(0.42, 0.42, 13, 6),
      new THREE.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.6 }),
      bookX - 2.5,
      2.45,
      bookZ - 0.5,
      0.45,
    );
    pencil.rotation.z = Math.PI / 2;
  }

  return { meshes, owned };
}
