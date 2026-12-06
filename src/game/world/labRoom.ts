// Окружающая комната большой лаборатории: потолок с люминесцентными лампами,
// вентиляционные короба, стены с окнами наблюдения и пол далеко под столом.

import * as THREE from 'three';

import type { Maze } from '../../core/maze.ts';
import { TILE as T } from '../config.ts';
import { LAB_FLOOR_Y } from './ground.ts';
import { litMaterial, mesh } from './scene.ts';

const CEILING_Y = 36;

export function buildLabRoom(maze: Maze, ceilingTex: THREE.Texture, wallTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const W = maze.width * T;
  const H = maze.height * T;
  const cx = W / 2;
  const cz = H / 2;
  const halfW = Math.max(58, W * 0.72 + 34);
  const halfD = Math.max(58, H * 0.72 + 34);
  const roomW = halfW * 2;
  const roomD = halfD * 2;
  const wallH = CEILING_Y - LAB_FLOOR_Y;
  const wallY = (CEILING_Y + LAB_FLOOR_Y) / 2;

  /** Копия общей текстуры со своим числом повторов. */
  const tiled = (tex: THREE.Texture, repeatX: number, repeatY: number) => {
    const copy = tex.clone();
    copy.repeat.set(repeatX, repeatY);
    copy.needsUpdate = true;
    return copy;
  };

  const ceilTex = tiled(ceilingTex, Math.max(4, Math.round(roomW / 18)), Math.max(4, Math.round(roomD / 18)));
  const ceiling = mesh(new THREE.PlaneGeometry(roomW, roomD), litMaterial(ceilTex, 0.55, 0.9), 'none', cx, CEILING_Y, cz);
  ceiling.rotation.x = Math.PI / 2;

  const floorMat = new THREE.MeshStandardMaterial({ color: 0x7b8994, roughness: 0.85 });
  const floor = mesh(new THREE.PlaneGeometry(roomW, roomD), floorMat, 'none', cx, LAB_FLOOR_Y, cz);
  floor.rotation.x = -Math.PI / 2;
  group.add(ceiling, floor);

  // Четыре стены: плоскость смотрит внутрь комнаты.
  const wall = (width: number, x: number, z: number, rotationY: number, material: THREE.Material) => {
    const m = mesh(new THREE.PlaneGeometry(width, wallH), material, 'none', x, wallY, z);
    m.rotation.y = rotationY;
    return m;
  };
  const wallMat = (width: number) => new THREE.MeshStandardMaterial({
    map: tiled(wallTex, Math.max(2, Math.round(width / 55)), 1),
    emissive: 0xdcebf2,
    emissiveIntensity: 0.16,
    roughness: 0.88,
  });
  const matNS = wallMat(roomW);
  const matEW = wallMat(roomD);
  group.add(
    wall(roomW, cx, cz - halfD, 0, matNS),
    wall(roomW, cx, cz + halfD, Math.PI, matNS),
    wall(roomD, cx - halfW, cz, Math.PI / 2, matEW),
    wall(roomD, cx + halfW, cz, -Math.PI / 2, matEW),
  );

  // Вентиляционные короба и лампы-балки под потолком — дают параллакс при взгляде вверх.
  const ductGeom = new THREE.BoxGeometry(roomW, 1.9, 3.0);
  const ductMat = new THREE.MeshStandardMaterial({ color: 0xb6c4cf, roughness: 0.55, metalness: 0.35 });
  for (const dz of [-halfD * 0.42, halfD * 0.42]) group.add(mesh(ductGeom, ductMat, 'none', cx, CEILING_Y - 1.15, cz + dz));

  const lampGeom = new THREE.BoxGeometry(Math.min(roomW * 0.72, W + 24), 0.55, 1.35);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4fcff, emissiveIntensity: 1.0, roughness: 0.2 });
  for (const dz of [-H * 0.25, H * 0.25]) group.add(mesh(lampGeom, lampMat, 'none', cx, CEILING_Y - 4.2, cz + dz));

  return group;
}
