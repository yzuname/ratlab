// Одна игровая сессия: 3D-мир лаборатории, игрок-крыса, автопилот, таймер и условие победы.

import type * as THREE from 'three';

import { backspaceLock, hudDoorNear, lockedDoorNear, submitLock, typeLockDigit, unlockLock } from '../core/doors.ts';
import type { TrainingFactor } from '../core/hints.ts';
import type { Maze } from '../core/maze.ts';
import { shortestPathLength } from '../core/pathfinding.ts';
import { hashString, seededRandom } from '../core/random.ts';
import { enteredTube, type Door, type TubeDoor } from '../core/tubes.ts';
import { AutoPilot } from './autopilot.ts';
import { TILE, TILE_METERS } from './config.ts';
import type { Input } from './input.ts';
import { Player, readControls } from './player.ts';
import type { Sounds } from './sounds.ts';
import { facingToYaw, tileCenter } from './world/coords.ts';
import type { TubeRideTrack } from './world/tubeRide.ts';
import { LabWorld, type SharedResources } from './world/world.ts';

export interface SessionOptions {
  at?: number[];
  autowalk?: boolean;
  speed?: number;
  seed?: number;
  deterministic?: boolean;
  factor?: TrainingFactor;
}

export class GameSession {
  readonly maze: Maze;
  readonly factor: TrainingFactor | undefined;
  readonly world: LabWorld;
  readonly player: Player;
  readonly autopilot: AutoPilot | undefined;
  readonly speed: number;
  elapsed = 0;
  private readonly sounds: Sounds | undefined;
  private ride: { door: TubeDoor; track: TubeRideTrack; elapsed: number } | undefined;

  constructor(maze: Maze, res: SharedResources, sounds?: Sounds, options: SessionOptions = {}) {
    this.maze = maze;
    this.factor = options.factor;
    this.sounds = sounds;
    this.speed = Math.max(1, options.speed ?? 1);
    const rand = options.seed !== undefined
      ? seededRandom(options.seed)
      : options.deterministic
        ? seededRandom(hashString(maze.source ?? maze.name))
        : Math.random;

    this.world = new LabWorld(maze, res, rand, options.factor);
    this.player = new Player(this.world, sounds);

    const at = options.at;
    if (at && at.length >= 2 && Number.isFinite(at[0]) && Number.isFinite(at[1])) {
      const p = tileCenter({ col: at[0], row: at[1] });
      this.player.x = p.x;
      this.player.z = p.z;
      if (at.length >= 3 && Number.isFinite(at[2])) this.player.yaw = at[2];
      if (at.length >= 4 && Number.isFinite(at[3])) this.player.pitch = at[3];
    }
    this.world.updateFocus(this.player.x, this.player.z);
    this.autopilot = options.autowalk ? new AutoPilot(maze) : undefined;
  }

  get isRidingTube(): boolean {
    return this.ride !== undefined;
  }

  /** Дверь для панели на экране: запертая рядом или только что открытая. */
  get hudDoor(): Door | undefined {
    return this.ride ? undefined : hudDoorNear(this.world.doors, this.player.x, this.player.z);
  }

  /** Цифры, Backspace и Enter для ближайшей запертой двери. true — клавиша обработана. */
  handleDoorKey(e: KeyboardEvent): boolean {
    const door = this.ride ? undefined : lockedDoorNear(this.world.doors, this.player.x, this.player.z);
    if (!door || e.ctrlKey || e.metaKey || e.altKey) return false;

    const erase = e.code === 'Backspace';
    const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
    const digit = extractDigit(e);
    if (!erase && !enter && digit === undefined) return false;
    e.preventDefault();
    if (e.repeat && !erase) return true;

    const result = erase ? backspaceLock(door) : enter ? submitLock(door) : typeLockDigit(door, digit!);
    if (result === 'unlocked') this.sounds?.playDoorOpen();
    else if (result === 'wrong') this.sounds?.playWrong();
    else if (result === 'typed') this.sounds?.playKeyClick();
    return true;
  }

  /** Один кадр симуляции. Возвращает true, если крыса вышла через шлюз (победа). */
  step(dt: number, input: Input): boolean {
    const mouse = input.takeMouseDelta();

    if (this.ride) {
      this.elapsed += dt;
      this.world.updateDoors(dt);
      this.ride.elapsed += dt;
      if (this.ride.elapsed >= this.ride.track.duration) this.finishRide(this.ride.door);
      return false;
    }

    this.player.look(mouse.x, mouse.y);

    // Автопилот на большой скорости делает много фиксированных шагов за кадр.
    const substeps = this.autopilot ? this.speed : 1;
    const stepDt = this.autopilot ? 1 / 60 : dt;
    let won = false;
    for (let i = 0; i < substeps && !won && !this.ride; i++) {
      if (this.autopilot) {
        const lockedExit = lockedDoorNear(this.world.exitDoors, this.player.x, this.player.z);
        if (lockedExit) unlockLock(lockedExit);
      }
      this.world.updateDoors(stepDt);
      this.player.update(stepDt, this.autopilot ? this.autopilot.steer(this.player) : readControls(input));
      this.elapsed += stepDt;
      won = !this.maze.inBounds(this.player.tile.col, this.player.tile.row);

      const tube = this.autopilot ? undefined : enteredTube(this.world.tubeDoors, this.player.x, this.player.z);
      if (tube) {
        const track = this.world.startTubeRide(tube);
        this.ride = { door: tube, track, elapsed: 0 };
        this.sounds?.playTubeRide(track.duration);
      }
    }
    this.world.updateFocus(this.player.x, this.player.z);
    return won;
  }

  applyTo(camera: THREE.PerspectiveCamera): void {
    if (!this.ride) {
      this.player.applyTo(camera);
      return;
    }
    const pos = this.ride.track.applyToCamera(camera, this.ride.elapsed / this.ride.track.duration);
    this.world.updateFocus(pos.x, pos.z);
  }

  /** Пройденное расстояние в реальных метрах настольного лабиринта. */
  walkedDistanceMeters(): number {
    return (this.player.distance / TILE) * TILE_METERS;
  }

  shortestDistanceMeters(): number {
    return (shortestPathLength(this.maze) ?? 0) * TILE_METERS;
  }

  dispose(): void {
    this.world.dispose();
  }

  private finishRide(door: TubeDoor): void {
    const dest = tileCenter(door.targetCell);
    this.player.teleportTo(dest.x, dest.z, facingToYaw(door.targetFacing));
    this.world.endTubeRide();
    this.ride = undefined;
    this.world.updateFocus(this.player.x, this.player.z);
  }
}

/** Цифра 0–9 с основного ряда или Numpad независимо от раскладки клавиатуры. */
function extractDigit(e: KeyboardEvent): string | undefined {
  if (e.code.startsWith('Digit') && e.code.length === 6) return e.code[5];
  if (e.code.startsWith('Numpad') && e.code.length === 7 && e.code[6] >= '0' && e.code[6] <= '9') return e.code[6];
  if (e.key.length === 1 && e.key >= '0' && e.key <= '9') return e.key;
  return undefined;
}
