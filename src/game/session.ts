// Одна игровая сессия: 3D-мир лаборатории, игрок-крыса, автопилот, таймер и условие победы.

import type * as THREE from 'three';

import { backspaceLock, submitLock, typeLockDigit, type CodeLockDoor } from '../core/codeLock.ts';
import { hashString, seededRandom } from '../core/generator.ts';
import type { TaskGenerator } from '../core/hints.ts';
import type { Maze } from '../core/maze.ts';
import { shortestPathLength } from '../core/pathfinding.ts';
import type { PortalDoorState } from '../core/portalDoors.ts';
import { AutoPilot } from './autopilot.ts';
import { TILE, TILE_METERS } from './config.ts';
import type { Footsteps } from './footsteps.ts';
import type { Input } from './input.ts';
import { Player, readControls, type Controls } from './player.ts';
import { facingToYaw, tileCenter } from './world/coords.ts';
import type { TubeRideTrack } from './world/portalDoor.ts';
import { LabWorld, type SharedResources } from './world/world.ts';

export interface SessionOptions {
  at?: number[];
  autowalk?: boolean;
  speed?: number;
  seed?: number;
  deterministic?: boolean;
  tasks?: TaskGenerator;
}

export class GameSession {
  readonly maze: Maze;
  readonly world: LabWorld;
  readonly player: Player;
  readonly autopilot: AutoPilot | undefined;
  readonly speed: number;
  elapsed = 0;
  private readonly footsteps: Footsteps | undefined;
  private tubeRide: { door: PortalDoorState; track: TubeRideTrack; elapsed: number } | undefined;

  constructor(maze: Maze, res: SharedResources, footsteps?: Footsteps, options: SessionOptions = {}) {
    this.maze = maze;
    this.footsteps = footsteps;
    this.speed = Math.max(1, options.speed ?? 1);
    const rand = options.seed !== undefined
      ? seededRandom(options.seed)
      : options.deterministic
        ? seededRandom(hashString(maze.source ?? maze.name))
        : Math.random;

    this.world = new LabWorld(maze, res, { tasks: options.tasks, rand });
    this.player = new Player(this.world, footsteps);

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

  /** Идёт ли сейчас поездка крысы внутри пластиковой трубы. */
  get isRidingTube(): boolean {
    return this.tubeRide !== undefined;
  }

  /** Запертая дверь (выхода или трубы) рядом с игроком, когда активен ввод ответа. */
  get activeDoor(): CodeLockDoor | undefined {
    if (this.tubeRide) return undefined;
    return this.world.doors.activeDoorNear(this.player.x, this.player.z)
      ?? this.world.portals.activeDoorNear(this.player.x, this.player.z);
  }

  /** Дверь для отображения на HUD (запертая рядом или только что открывшаяся). */
  get hudDoor(): CodeLockDoor | undefined {
    if (this.tubeRide) return undefined;
    return this.world.doors.hudDoorNear(this.player.x, this.player.z)
      ?? this.world.portals.hudDoorNear(this.player.x, this.player.z);
  }

  /** Обработка ввода цифр/Backspace/Enter для ближайшей запертой двери (выхода или портала). */
  handleDoorKey(e: KeyboardEvent): boolean {
    const door = this.activeDoor;
    if (!door || e.ctrlKey || e.metaKey || e.altKey) return false;

    if (e.code === 'Backspace') {
      e.preventDefault();
      if (backspaceLock(door)) {
        this.footsteps?.playKeyClick();
        this.world.syncDoors();
      }
      return true;
    }

    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (e.repeat) return true;
      const res = submitLock(door);
      if (res === 'unlocked') {
        this.footsteps?.playDoorOpen();
        this.world.syncDoors();
      } else if (res === 'wrong') {
        this.footsteps?.playWrong();
        this.world.syncDoors();
      }
      return true;
    }

    const digit = extractDigit(e);
    if (digit !== undefined) {
      e.preventDefault();
      if (e.repeat) return true;
      const res = typeLockDigit(door, digit);
      if (res === 'unlocked') {
        this.footsteps?.playDoorOpen();
        this.world.syncDoors();
      } else if (res === 'typed') {
        this.footsteps?.playKeyClick();
        this.world.syncDoors();
      }
      return true;
    }

    return false;
  }

  /** Один кадр симуляции. Возвращает true, если крыса вышла через шлюз лабиринта (победа). */
  step(dt: number, input: Input): boolean {
    const mouse = input.takeMouseDelta();

    // Во время поездки внутри пластиковой трубы камера плавно летит вдоль неё к выходу
    if (this.tubeRide) {
      this.elapsed += dt;
      this.world.updateDoors(dt);
      this.tubeRide.elapsed += dt;
      if (this.tubeRide.elapsed >= this.tubeRide.track.duration) {
        const dest = tileCenter(this.tubeRide.door.targetCell);
        this.player.teleportTo(dest.x, dest.z, facingToYaw(this.tubeRide.door.targetFacing));
        this.world.setActiveTubeRide(undefined);
        this.tubeRide = undefined;
        this.world.updateFocus(this.player.x, this.player.z);
      }
      return false;
    }

    this.player.look(mouse.x, mouse.y);

    const substeps = this.autopilot ? this.speed : 1;
    let won = false;
    for (let i = 0; i < substeps && !won; i++) {
      const stepDt = this.autopilot ? 1 / 60 : dt;
      if (this.autopilot) {
        const lockedExit = this.world.doors.activeDoorNear(this.player.x, this.player.z);
        if (lockedExit) this.world.doors.unlock(lockedExit);
      }
      this.world.updateDoors(stepDt);
      const controls: Controls = this.autopilot ? this.autopilot.steer(this.player) : readControls(input);
      this.player.update(stepDt, controls);
      if (!this.autopilot) {
        const portal = this.world.portals.checkTeleport(this.player.x, this.player.z);
        if (portal) {
          const track = this.world.rideTrackFor(portal);
          if (track) {
            this.tubeRide = { door: portal, track, elapsed: 0 };
            this.world.setActiveTubeRide(portal);
            this.footsteps?.playTubeRide(track.duration);
            break;
          }
          const dest = tileCenter(portal.targetCell);
          this.player.teleportTo(dest.x, dest.z, facingToYaw(portal.targetFacing));
        }
      }
      this.elapsed += stepDt;
      if (!this.maze.inBounds(this.player.tile.col, this.player.tile.row)) won = true;
    }
    this.world.updateFocus(this.player.x, this.player.z);
    return won;
  }

  applyTo(camera: THREE.PerspectiveCamera): void {
    if (this.tubeRide) {
      const u = this.tubeRide.elapsed / this.tubeRide.track.duration;
      const pos = this.tubeRide.track.applyToCamera(camera, u);
      this.world.updateFocus(pos.x, pos.z);
      return;
    }
    this.player.applyTo(camera);
  }

  /** Пройденное расстояние в реальных метрах настольного лабиринта (1 клетка = 20 см). */
  walkedDistanceMeters(): number {
    return (this.player.distance / TILE) * TILE_METERS;
  }

  shortestDistanceMeters(): number {
    return (shortestPathLength(this.maze) ?? 0) * TILE_METERS;
  }

  dispose(): void {
    this.world.dispose();
  }
}

/** Извлечь цифру 0–9 с основного ряда или Numpad независимо от раскладки клавиатуры. */
function extractDigit(e: KeyboardEvent): string | undefined {
  if (e.code.startsWith('Digit') && e.code.length === 6) return e.code[5];
  if (e.code.startsWith('Numpad') && e.code.length === 7 && e.code[6] >= '0' && e.code[6] <= '9') return e.code[6];
  if (e.key.length === 1 && e.key >= '0' && e.key <= '9') return e.key;
  return undefined;
}
