// Окружающая комната большой лаборатории: потолок с люминесцентными лампами,
// вентиляционные короба, стены с окнами наблюдения и пол далеко под столом.

import * as THREE from 'three';

import type { Maze } from '../../core/maze.ts';
import { TILE as T } from '../config.ts';
import { LAB_FLOOR_Y } from './ground.ts';
import type { Disposable } from './props.ts';

export interface LabRoomResult {
  group: THREE.Group;
  owned: Disposable[];
}

export function buildLabRoom(
  maze: Maze,
  ceilingTex: THREE.Texture,
  wallTex: THREE.Texture,
): LabRoomResult {
  const group = new THREE.Group();
  const owned: Disposable[] = [];

  const W = maze.width * T;
  const H = maze.height * T;
  const cx = W / 2;
  const cz = H / 2;

  const halfW = Math.max(58, W * 0.72 + 34);
  const halfD = Math.max(58, H * 0.72 + 34);
  const roomW = halfW * 2;
  const roomD = halfD * 2;
  const ceilingY = 36;
  const wallH = ceilingY - LAB_FLOOR_Y;
  const wallCenterY = (ceilingY + LAB_FLOOR_Y) / 2;

  // Потолок лаборатории со светящимися люминесцентными панелями.
  const ceilTex = ceilingTex.clone();
  ceilTex.repeat.set(Math.max(4, Math.round(roomW / 18)), Math.max(4, Math.round(roomD / 18)));
  ceilTex.needsUpdate = true;
  const ceilGeom = new THREE.PlaneGeometry(roomW, roomD);
  const ceilMat = new THREE.MeshStandardMaterial({
    map: ceilTex,
    emissive: 0xffffff,
    emissiveMap: ceilTex,
    emissiveIntensity: 0.55,
    roughness: 0.9,
  });
  const ceilMesh = new THREE.Mesh(ceilGeom, ceilMat);
  ceilMesh.position.set(cx, ceilingY, cz);
  ceilMesh.rotation.x = Math.PI / 2;
  group.add(ceilMesh);
  owned.push(ceilTex, ceilGeom, ceilMat);

  // Пол большой лаборатории далеко под столом.
  const floorGeom = new THREE.PlaneGeometry(roomW, roomD);
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x7b8994, roughness: 0.85 });
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.position.set(cx, LAB_FLOOR_Y, cz);
  floorMesh.rotation.x = -Math.PI / 2;
  group.add(floorMesh);
  owned.push(floorGeom, floorMat);

  // Четыре стены лаборатории с окнами наблюдения, плиткой и шкафами.
  const wallNS = wallTex.clone();
  wallNS.repeat.set(Math.max(2, Math.round(roomW / 55)), 1);
  wallNS.needsUpdate = true;
  const matNS = new THREE.MeshStandardMaterial({
    map: wallNS,
    emissive: 0xdcebf2,
    emissiveIntensity: 0.16,
    roughness: 0.88,
  });

  const wallEW = wallTex.clone();
  wallEW.repeat.set(Math.max(2, Math.round(roomD / 55)), 1);
  wallEW.needsUpdate = true;
  const matEW = new THREE.MeshStandardMaterial({
    map: wallEW,
    emissive: 0xdcebf2,
    emissiveIntensity: 0.16,
    roughness: 0.88,
  });

  const geomNS = new THREE.PlaneGeometry(roomW, wallH);
  const geomEW = new THREE.PlaneGeometry(roomD, wallH);

  const north = new THREE.Mesh(geomNS, matNS);
  north.position.set(cx, wallCenterY, cz - halfD);

  const south = new THREE.Mesh(geomNS, matNS);
  south.position.set(cx, wallCenterY, cz + halfD);
  south.rotation.y = Math.PI;

  const west = new THREE.Mesh(geomEW, matEW);
  west.position.set(cx - halfW, wallCenterY, cz);
  west.rotation.y = Math.PI / 2;

  const east = new THREE.Mesh(geomEW, matEW);
  east.position.set(cx + halfW, wallCenterY, cz);
  east.rotation.y = -Math.PI / 2;

  group.add(north, south, west, east);
  owned.push(wallNS, matNS, wallEW, matEW, geomNS, geomEW);

  // Потолочные вентиляционные трубы и светильники — дают живой параллакс при взгляде вверх.
  const ductGeom = new THREE.BoxGeometry(roomW, 1.9, 3.0);
  const ductMat = new THREE.MeshStandardMaterial({ color: 0xb6c4cf, roughness: 0.55, metalness: 0.35 });
  for (const offset of [-halfD * 0.42, halfD * 0.42]) {
    const duct = new THREE.Mesh(ductGeom, ductMat);
    duct.position.set(cx, ceilingY - 1.15, cz + offset);
    group.add(duct);
  }
  owned.push(ductGeom, ductMat);

  // Длинные подвесные лампы-балки над испытательным столом.
  const lampBarGeom = new THREE.BoxGeometry(Math.min(roomW * 0.72, W + 24), 0.55, 1.35);
  const lampBarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf4fcff,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  for (const dz of [-H * 0.25, H * 0.25]) {
    const bar = new THREE.Mesh(lampBarGeom, lampBarMat);
    bar.position.set(cx, ceilingY - 4.2, cz + dz);
    group.add(bar);
  }
  owned.push(lampBarGeom, lampBarMat);

  return { group, owned };
}
