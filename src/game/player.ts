// Игрок (лабораторная крыса): WASD + мышь или только стрелки, Shift — бег,
// быстрое покачивание головы, цокот лапок. Экспоненциальное сглаживание не зависит от FPS.

import * as THREE from 'three';

import { moveCircle, pushFromCircles, resolve } from '../core/collision.ts';
import { clampAxis, scaleMoveVector } from '../core/controls.ts';
import type { Cell } from '../core/maze.ts';
import {
  ACCELERATION, DEG, EYE_HEIGHT, HEAD_BOB, MOUSE_SENSITIVITY, PLAYER_RADIUS, RUN_SPEED, STRIDE, TILE, TURN_ACCELERATION,
  TURN_SPEED, WALK_SPEED,
} from './config.ts';
import type { Sounds } from './sounds.ts';
import type { Input } from './input.ts';
import { tileAt } from './world/coords.ts';
import type { LabWorld } from './world/world.ts';

export interface Controls {
  forward: number;
  side: number;
  turn: number;
  run: boolean;
}

export function readControls(input: Input): Controls {
  const stick = input.stick;
  return {
    // Две схемы одновременно: WASD + мышь / сенсорный стик (A/D — шаг вбок) и одни стрелки (←/→ — поворот).
    forward: clampAxis(+input.isDown('KeyW', 'ArrowUp') - +input.isDown('KeyS', 'ArrowDown') + stick.forward),
    side: clampAxis(+input.isDown('KeyD') - +input.isDown('KeyA') + stick.side),
    turn: +input.isDown('ArrowRight') - +input.isDown('ArrowLeft'),
    run: input.isDown('ShiftLeft', 'ShiftRight') || stick.run,
  };
}

/** Независящий от частоты кадров коэффициент сглаживания. */
const expSmooth = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export class Player {
  x: number;
  z: number;
  yaw: number;     // 0 — смотрим на север (-z), 90 — на восток
  pitch = 0;
  distance = 0;
  private vx = 0;
  private vz = 0;
  private phase = 0;
  private stepAcc = 0;
  private bobWeight = 0;
  private turnVel = 0;
  private readonly rightVec = new THREE.Vector3();
  private readonly world: LabWorld;
  private readonly sounds: Sounds | undefined;

  constructor(world: LabWorld, sounds?: Sounds) {
    this.world = world;
    this.sounds = sounds;
    const start = world.startPose();
    this.x = start.x;
    this.z = start.z;
    this.yaw = start.yaw;
  }

  get tile(): Cell { return tileAt(this.x, this.z); }
  get scurryPhase(): number { return this.phase; }
  get scurryAmount(): number { return this.bobWeight; }

  look(dx: number, dy: number, sensitivity = MOUSE_SENSITIVITY): void {
    this.yaw = (this.yaw + dx * sensitivity) % 360;
    this.pitch = Math.min(85, Math.max(-85, this.pitch - dy * sensitivity));
  }

  /** Мгновенный перенос в целевую точку (по завершении поездки по трубе) с обнулением инерции. */
  teleportTo(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.pitch = 0;
    this.vx = 0;
    this.vz = 0;
    this.turnVel = 0;
    this.bobWeight = 0;
  }

  update(dt: number, c: Controls): void {
    dt = Math.min(dt, 0.1);
    const speed = c.run ? RUN_SPEED : WALK_SPEED;

    // Поворот стрелками — с плавным разгоном и торможением, чтобы не дёргалось.
    const targetTurn = c.turn * TURN_SPEED * (c.run ? 1.35 : 1);
    this.turnVel += (targetTurn - this.turnVel) * expSmooth(TURN_ACCELERATION, dt);
    this.yaw = (this.yaw + this.turnVel * dt) % 360;

    const y = this.yaw * DEG;
    const fx = Math.sin(y);
    const fz = -Math.cos(y);
    const rx = Math.cos(y);
    const rz = Math.sin(y);
    const { vx: tx, vz: tz } = scaleMoveVector(fx, fz, rx, rz, c.forward, c.side, speed);
    const k = expSmooth(ACCELERATION, dt);
    this.vx += (tx - this.vx) * k;
    this.vz += (tz - this.vz) * k;

    const ox = this.x;
    const oz = this.z;
    let p = moveCircle(this.x, this.z, this.vx * dt, this.vz * dt, PLAYER_RADIUS, this.world.isSolid, TILE);
    p = pushFromCircles(p.x, p.z, PLAYER_RADIUS, this.world.stands);
    p = resolve(p.x, p.z, PLAYER_RADIUS, this.world.isSolid, TILE);   // стойка могла толкнуть в стену
    this.x = p.x;
    this.z = p.z;
    const moved = Math.hypot(this.x - ox, this.z - oz);
    if (dt > 0) {   // упёрлись в картонную стенку — скорость гасится
      this.vx = (this.x - ox) / dt;
      this.vz = (this.z - oz) / dt;
    }
    this.distance += moved;

    this.phase += (moved / STRIDE) * Math.PI;
    this.stepAcc += moved;
    if (this.stepAcc >= STRIDE) {
      this.stepAcc -= STRIDE;
      this.sounds?.playStep(c.run);
    }
    const walking = Math.min(1, Math.hypot(this.vx, this.vz) / WALK_SPEED);
    this.bobWeight += (walking - this.bobWeight) * expSmooth(8, dt);
  }

  applyTo(camera: THREE.PerspectiveCamera): void {
    const w = this.bobWeight;
    const bob = HEAD_BOB * w * (Math.abs(Math.sin(this.phase)) - 1);
    const roll = 0.55 * w * Math.sin(this.phase) * DEG;
    const y = this.yaw * DEG;
    const p = this.pitch * DEG;
    camera.position.set(this.x, EYE_HEIGHT + bob, this.z);
    this.rightVec.set(Math.cos(y), 0, Math.sin(y));
    camera.up.set(0, Math.cos(roll), 0).addScaledVector(this.rightVec, Math.sin(roll)).normalize();
    camera.lookAt(
      this.x + Math.sin(y) * Math.cos(p),
      camera.position.y + Math.sin(p),
      this.z - Math.cos(y) * Math.cos(p),
    );
  }
}
