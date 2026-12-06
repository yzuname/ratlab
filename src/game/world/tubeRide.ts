// Форма трубы над стенами лабиринта и траектория камеры при пролёте внутри неё.

import * as THREE from 'three';

import type { TubeSpec } from '../../core/tubes.ts';
import { EYE_HEIGHT } from '../config.ts';
import { dir3, tileCenter3 } from './coords.ts';

/**
 * Кривые трубы от входа к точке прибытия: outer — видимая снаружи часть (от верха дверцы
 * высотой doorHeight до раструба над точкой прибытия), ride — полный путь камеры.
 */
export function tubeCurves(
  tube: TubeSpec,
  index: number,
  doorHeight: number,
): { outer: THREE.CatmullRomCurve3; ride: THREE.CatmullRomCurve3 } {
  const entry = tileCenter3(tube.entryCell);
  const target = tileCenter3(tube.targetCell);
  const toWall = dir3(tube.facing);

  const delta = target.clone().sub(entry);
  const dist = Math.max(1, Math.hypot(delta.x, delta.z));
  const side = new THREE.Vector3(-delta.z / dist, 0, delta.x / dist);
  const wave = Math.min(1.3, dist * 0.1) * (index % 2 === 0 ? 1 : -1);
  const archY = 4.35 + (index % 3) * 0.55;   // соседние трубы идут на разной высоте и не пересекаются

  const entryTop = entry.clone().setY(3.85);
  const mid1 = entry.clone().lerp(target, 0.30).addScaledVector(side, wave).setY(archY);
  const mid2 = entry.clone().lerp(target, 0.70).addScaledVector(side, -wave * 0.65).setY(archY + 0.22);
  const targetTop = target.clone().setY(3.85);
  const curve = (points: THREE.Vector3[]) => new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.45);

  return {
    outer: curve([
      entry.clone().addScaledVector(toWall, 0.52).setY(doorHeight + 0.18),
      entryTop, mid1, mid2, targetTop,
      target.clone().setY(2.18),
    ]),
    ride: curve([
      entry.clone().addScaledVector(toWall, 0.36).setY(EYE_HEIGHT + 0.04),
      entry.clone().addScaledVector(toWall, 0.12).setY(2.35),
      entryTop, mid1, mid2, targetTop,
      target.clone().setY(2.35),
      target.clone().setY(EYE_HEIGHT),
    ]),
  };
}

/** Предвычисленные кадры камеры вдоль трубы (параллельный перенос: без кувырков и gimbal lock). */
export class TubeRideTrack {
  readonly duration: number;
  private readonly points: THREE.Vector3[];
  private readonly forwards: THREE.Vector3[] = [];
  private readonly ups: THREE.Vector3[] = [];
  private readonly endForward: THREE.Vector3;

  constructor(curve: THREE.CatmullRomCurve3, targetFacing: THREE.Vector3) {
    const steps = 96;
    this.duration = Math.max(1.55, Math.min(2.35, 0.85 + curve.getLength() * 0.055));
    this.points = curve.getSpacedPoints(steps);
    this.endForward = targetFacing.clone().normalize();

    const worldUp = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= steps; i++) {
      const prev = this.points[Math.max(0, i - 1)];
      const next = this.points[Math.min(steps, i + 1)];
      this.forwards.push(next.clone().sub(prev).normalize());
    }

    const right = new THREE.Vector3().crossVectors(this.forwards[0], worldUp);
    if (right.lengthSq() < 1e-4) right.crossVectors(this.endForward, worldUp);
    let up = new THREE.Vector3().crossVectors(right.normalize(), this.forwards[0]).normalize();
    this.ups.push(up.clone());

    const q = new THREE.Quaternion();
    const level = new THREE.Vector3();
    for (let i = 1; i <= steps; i++) {
      const forward = this.forwards[i];
      q.setFromUnitVectors(this.forwards[i - 1], forward);
      up = up.clone().applyQuaternion(q).normalize();

      // На пологих участках мягко выравниваем горизонт, чтобы камера не заваливалась.
      const flatness = 1 - Math.abs(forward.y);
      if (flatness > 0.25) {
        level.copy(worldUp).addScaledVector(forward, -worldUp.dot(forward));
        if (level.lengthSq() > 1e-4) up.lerp(level.normalize(), flatness * 0.14).normalize();
      }
      this.ups.push(up.clone());
    }
  }

  /** Поставить камеру на долю пути u ∈ [0, 1]; возвращает её положение на плане. */
  applyToCamera(camera: THREE.PerspectiveCamera, u: number): { x: number; z: number } {
    const t = Math.max(0, Math.min(1, u));
    const eased = t < 0.5 ? 2 * t * t : 1 - ((2 - 2 * t) ** 2) / 2;   // разгон на входе, торможение на выходе

    const last = this.points.length - 1;
    const f = eased * last;
    const i = Math.min(last - 1, Math.floor(f));
    const pos = this.points[i].clone().lerp(this.points[i + 1], f - i);
    const forward = this.forwards[i].clone().lerp(this.forwards[i + 1], f - i).normalize();
    const up = this.ups[i].clone().lerp(this.ups[i + 1], f - i).normalize();

    // В конце взгляд плавно выравнивается по коридору назначения.
    if (t > 0.8) {
      const k = (t - 0.8) / 0.2;
      const s = k * k * (3 - 2 * k);
      forward.lerp(this.endForward, s).normalize();
      up.lerp(new THREE.Vector3(0, 1, 0), s).normalize();
    }

    camera.position.copy(pos);
    camera.up.copy(up);
    camera.lookAt(pos.clone().add(forward));
    return { x: pos.x, z: pos.z };
  }
}
