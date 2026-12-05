// Преобразование координат между схемой (col, row) и 3D-миром (x — восток, y — вверх, z — юг).
// Клетка (col, row) занимает x ∈ [col*T, (col+1)*T], z ∈ [row*T, (row+1)*T].

import * as THREE from 'three';

import { EAST, NORTH, SOUTH, sameCell, type Cell } from '../../core/maze.ts';
import { DEG, LIGHT_AZIMUTH, LIGHT_ELEVATION, TILE as T } from '../config.ts';

export function tileCenter(c: Cell): { x: number; z: number } {
  return { x: (c.col + 0.5) * T, z: (c.row + 0.5) * T };
}

export function tileCenter3(c: Cell): THREE.Vector3 {
  const p = tileCenter(c);
  return new THREE.Vector3(p.x, 0, p.z);
}

export function tileAt(x: number, z: number): Cell {
  return { col: Math.floor(x / T), row: Math.floor(z / T) };
}

export function dir3(d: Cell): THREE.Vector3 {
  return new THREE.Vector3(d.col, 0, d.row);
}

/** Вектор направо от того, кто смотрит в сторону facing. */
export function rightOf(facing: Cell): THREE.Vector3 {
  return new THREE.Vector3().crossVectors(dir3(facing), new THREE.Vector3(0, 1, 0)).normalize();
}

/** Направление по схеме → угол взгляда yaw (0 — север, 90 — восток). */
export function facingToYaw(facing: Cell): number {
  if (sameCell(facing, NORTH)) return 0;
  if (sameCell(facing, EAST)) return 90;
  if (sameCell(facing, SOUTH)) return 180;
  return 270;
}

/** Направление на источник света (азимут от севера по часовой, угол возвышения). */
export function lightDirection(azimuthDeg: number, elevationDeg: number): THREE.Vector3 {
  const az = azimuthDeg * DEG;
  const el = elevationDeg * DEG;
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    -Math.cos(az) * Math.cos(el),
  ).normalize();
}

export const TO_LAB_LIGHT = lightDirection(LIGHT_AZIMUTH, LIGHT_ELEVATION);
