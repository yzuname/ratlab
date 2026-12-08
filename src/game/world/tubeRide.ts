// Форма трубы над стенами лабиринта и траектория камеры при пролёте внутри неё.

import * as THREE from 'three';

import type { TubeSpec } from '../../core/tubes.ts';
import { EYE_HEIGHT, WALL_HEIGHT } from '../config.ts';
import { dir3, tileCenter3 } from './coords.ts';

/** Глубина вертикальной шахты трубы внутри картонной стены (от центра входной клетки). */
const SHAFT_DEPTH = 1.72;
const WALL_FACE = 1.0;

export interface TubeCurves {
  /** Непрозрачное колено внутри картонной стены (от устья дверцы до крыши стены). */
  readonly shaft: THREE.CatmullRomCurve3;
  /** Видимая снаружи труба от верхнего среза стены до раструба над точкой прибытия. */
  readonly outer: THREE.CatmullRomCurve3;
  /** Полная траектория камеры во время пролёта. */
  readonly ride: THREE.CatmullRomCurve3;
  /** Точка выхода трубы из верхнего среза картонной стены (для посадочного фланца). */
  readonly wallExit: THREE.Vector3;
}

/**
 * Кривые трубы от входа в стене к точке прибытия: колено уходит вглубь картонной стены,
 * поднимается вертикально к её верхнему срезу и дугой летит над лабиринтом к коврику.
 */
export function tubeCurves(tube: TubeSpec, index: number, mouthY: number): TubeCurves {
  const entry = tileCenter3(tube.entryCell);
  const target = tileCenter3(tube.targetCell);
  const toWall = dir3(tube.facing);

  const shaftBase = entry.clone().addScaledVector(toWall, SHAFT_DEPTH);
  const wallExit = shaftBase.clone().setY(WALL_HEIGHT);

  const delta = target.clone().sub(shaftBase);
  const dist = Math.max(1, Math.hypot(delta.x, delta.z));
  const side = new THREE.Vector3(-delta.z / dist, 0, delta.x / dist);
  const wave = Math.min(1.3, dist * 0.1) * (index % 2 === 0 ? 1 : -1);
  const archY = 4.35 + (index % 3) * 0.55;   // соседние трубы идут на разной высоте и не пересекаются

  // Плавное 90°-колено внутри стены радиуса R = 0.71: от горизонтального устья (s = 1.01) к вертикали (s = 1.72).
  const elbowStart = WALL_FACE + 0.01;
  const bendR = SHAFT_DEPTH - elbowStart;
  const bendCenterY = mouthY + bendR;
  const elbowPt = (angle: number) =>
    entry.clone()
      .addScaledVector(toWall, elbowStart + bendR * Math.cos(angle))
      .setY(bendCenterY + bendR * Math.sin(angle));

  const shaftPoints = [
    elbowPt(-Math.PI / 2),
    elbowPt(-Math.PI / 3),
    elbowPt(-Math.PI / 6),
    elbowPt(0),
    shaftBase.clone().setY((bendCenterY + WALL_HEIGHT) / 2),
    shaftBase.clone().setY(WALL_HEIGHT + 0.02),
  ];

  const outerStart = shaftBase.clone().setY(WALL_HEIGHT - 0.04);
  const entryTop = shaftBase.clone().setY(4.05);
  const mid1 = shaftBase.clone().lerp(target, 0.30).addScaledVector(side, wave).setY(archY);
  const mid2 = shaftBase.clone().lerp(target, 0.70).addScaledVector(side, -wave * 0.65).setY(archY + 0.22);
  const targetTop = target.clone().setY(3.85);
  const targetExit = target.clone().setY(2.18);
  const curve = (points: THREE.Vector3[]) => new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.45);

  return {
    shaft: curve(shaftPoints),
    outer: curve([outerStart, entryTop, mid1, mid2, targetTop, targetExit]),
    ride: curve([
      ...shaftPoints.slice(0, -1),
      outerStart,
      entryTop, mid1, mid2, targetTop,
      targetExit,
      target.clone().setY(EYE_HEIGHT),
    ]),
    wallExit,
  };
}

/** Повернуть вектор up вокруг оси forward в сторону desiredUp на долю rate ∈ [0, 1] без схлопывания при 180°. */
function rollToward(up: THREE.Vector3, forward: THREE.Vector3, desiredUp: THREE.Vector3, rate: number): void {
  const target = desiredUp.clone().addScaledVector(forward, -desiredUp.dot(forward));
  if (target.lengthSq() < 1e-4) return;
  target.normalize();
  const cosA = Math.max(-1, Math.min(1, up.dot(target)));
  const sinA = new THREE.Vector3().crossVectors(up, target).dot(forward);
  up.applyAxisAngle(forward, Math.atan2(sinA, cosA) * rate).normalize();
}

/** Предвычисленные кадры камеры вдоль трубы (параллельный перенос: без кувырков и gimbal lock). */
export class TubeRideTrack {
  readonly duration: number;
  private readonly points: THREE.Vector3[];
  private readonly forwards: THREE.Vector3[] = [];
  private readonly ups: THREE.Vector3[] = [];
  private readonly endForward: THREE.Vector3;

  constructor(curve: THREE.CatmullRomCurve3, targetFacing: THREE.Vector3) {
    const steps = 112;
    this.duration = Math.max(1.65, Math.min(2.45, 0.95 + curve.getLength() * 0.055));
    this.points = curve.getSpacedPoints(steps);
    this.endForward = targetFacing.clone().normalize();

    const worldUp = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= steps; i++) {
      const prev = this.points[Math.max(0, i - 1)];
      const next = this.points[Math.min(steps, i + 1)];
      this.forwards.push(next.clone().sub(prev).normalize());
    }

    // Горизонтальное направление арки после выхода из стены: на вертикальном подъёме плавно разворачиваемся к нему.
    const archDir = this.points[Math.round(steps * 0.35)].clone().sub(this.points[0]).setY(0);
    const climbUp = archDir.lengthSq() > 1e-4 ? archDir.normalize().negate() : undefined;

    const right = new THREE.Vector3().crossVectors(this.forwards[0], worldUp);
    if (right.lengthSq() < 1e-4) right.crossVectors(this.endForward, worldUp);
    const up = new THREE.Vector3().crossVectors(right.normalize(), this.forwards[0]).normalize();
    this.ups.push(up.clone());

    const q = new THREE.Quaternion();
    for (let i = 1; i <= steps; i++) {
      const forward = this.forwards[i];
      q.setFromUnitVectors(this.forwards[i - 1], forward);
      up.applyQuaternion(q).normalize();

      // На подъёме в шахте заранее выравниваемся по направлению дуги, а на пологих участках — по горизонту.
      const flatness = 1 - Math.abs(forward.y);
      if (forward.y > 0.72 && i < steps * 0.35 && climbUp) {
        rollToward(up, forward, climbUp, 0.14);
      } else if (flatness > 0.22) {
        rollToward(up, forward, worldUp, flatness * 0.16);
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
