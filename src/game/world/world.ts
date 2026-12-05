// Сборка 3D-сцены лабораторного картонного лабиринта: картонные стены с космическими рисунками,
// светлая столешница, окружающая лаборатория с потолком и лампами, карточки подсказок, сыр и свет.

import * as THREE from 'three';

import type { Circle } from '../../core/collision.ts';
import { ExitDoorManager } from '../../core/exitDoor.ts';
import { getTaskGenerator, startFacing, type TaskGenerator } from '../../core/hints.ts';
import type { Maze } from '../../core/maze.ts';
import { PortalDoorManager, type PortalDoorState } from '../../core/portalDoors.ts';
import { TILE as T } from '../config.ts';
import { buildCardboardWalls } from './cardboard.ts';
import { facingToYaw, tileCenter } from './coords.ts';
import { ExitDoorsVisual } from './exitDoor.ts';
import { buildTableAndLabProps, buildTabletop } from './ground.ts';
import { buildLabRoom } from './labRoom.ts';
import { LabLighting } from './lighting.ts';
import { PortalDoorsVisual, type TubeRideTrack } from './portalDoor.ts';
import { buildCheeseRewards, buildExitSigns, buildHints, type Disposable } from './props.ts';
import {
  cardboardTopTextures, cardboardWallAtlas, labCeilingTexture, labTableTextures, labWallTexture, type TexturePair,
} from './textures.ts';
import { buildWallMaps } from './wallMap.ts';

/** Общие на всё время работы ресурсы: процедурные текстуры картона, стола и лаборатории. */
export class SharedResources {
  readonly cardboardWall: THREE.MeshStandardMaterial;
  readonly cardboardTop: THREE.MeshStandardMaterial;
  readonly table: THREE.MeshStandardMaterial;
  readonly stand: THREE.MeshStandardMaterial;
  readonly labCeiling: THREE.CanvasTexture;
  readonly labWall: THREE.CanvasTexture;
  readonly anisotropy: number;
  readonly maxTextureSize: number;
  private readonly pairs: TexturePair[];

  constructor(renderer: THREE.WebGLRenderer) {
    this.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.maxTextureSize = renderer.capabilities.maxTextureSize;

    const wall = cardboardWallAtlas(this.anisotropy);
    const top = cardboardTopTextures(this.anisotropy);
    const table = labTableTextures(this.anisotropy);
    this.pairs = [wall, top, table];
    this.labCeiling = labCeilingTexture(this.anisotropy);
    this.labWall = labWallTexture(this.anisotropy);

    this.cardboardWall = new THREE.MeshStandardMaterial({
      map: wall.color,
      normalMap: wall.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      vertexColors: true,
      roughness: 0.92,
      metalness: 0,
    });
    this.cardboardTop = new THREE.MeshStandardMaterial({
      map: top.color,
      normalMap: top.normal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      vertexColors: true,
      roughness: 0.88,
      metalness: 0,
    });
    this.table = new THREE.MeshStandardMaterial({
      map: table.color,
      normalMap: table.normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.04,
    });
    this.stand = new THREE.MeshStandardMaterial({
      color: 0xc2d0dc,
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.12,
    });
  }

  dispose(): void {
    for (const p of this.pairs) {
      p.color.dispose();
      p.normal.dispose();
    }
    this.labCeiling.dispose();
    this.labWall.dispose();
    for (const m of [this.cardboardWall, this.cardboardTop, this.table, this.stand]) m.dispose();
  }
}

export interface WorldOptions {
  tasks?: TaskGenerator;
  rand?: () => number;
}

export class LabWorld {
  readonly group = new THREE.Group();
  readonly maze: Maze;
  readonly posts: Circle[] = [];
  readonly doors: ExitDoorManager;
  readonly portals: PortalDoorManager;
  private readonly doorsVisual: ExitDoorsVisual;
  private readonly portalsVisual: PortalDoorsVisual;
  private readonly lighting: LabLighting;
  private readonly owned: Disposable[] = [];

  constructor(maze: Maze, res: SharedResources, options: WorldOptions = {}) {
    this.maze = maze;
    const tasks = options.tasks ?? getTaskGenerator();
    const rand = options.rand ?? Math.random;

    const cardboard = buildCardboardWalls(maze);
    this.addMesh(cardboard.walls, res.cardboardWall, true);
    this.addMesh(cardboard.tops, res.cardboardTop, true);
    this.addMesh(buildTabletop(maze), res.table, false);

    const tableProps = buildTableAndLabProps(maze);
    this.group.add(...tableProps.meshes);
    this.owned.push(...tableProps.owned);

    const room = buildLabRoom(maze, res.labCeiling, res.labWall);
    this.group.add(room.group);
    this.owned.push(...room.owned);

    const signs = buildExitSigns(maze, res.anisotropy);
    this.group.add(...signs.meshes);
    this.owned.push(...signs.owned);

    const cheese = buildCheeseRewards(maze);
    this.group.add(...cheese.meshes);
    this.owned.push(...cheese.owned);

    const hints = buildHints(maze, res.stand, res.anisotropy, tasks, rand);
    this.group.add(...hints.meshes);
    this.posts.push(...hints.posts);
    this.owned.push(...hints.owned);

    const wallMaps = buildWallMaps(maze, res.stand, res.anisotropy);
    this.group.add(...wallMaps.meshes);
    this.owned.push(...wallMaps.owned);

    this.doors = new ExitDoorManager(maze, tasks, rand, T);
    this.doorsVisual = new ExitDoorsVisual(maze, this.doors, res.anisotropy);
    this.group.add(this.doorsVisual.group);
    this.owned.push(this.doorsVisual);

    this.portals = new PortalDoorManager(maze, tasks, rand, T);
    this.portalsVisual = new PortalDoorsVisual(this.portals, res.anisotropy);
    this.group.add(this.portalsVisual.group);
    this.owned.push(this.portalsVisual);

    this.lighting = new LabLighting(maze.width * T, maze.height * T, res.maxTextureSize);
    this.group.add(this.lighting.group);
    this.owned.push(this.lighting);
  }

  isSolid = (gx: number, gz: number): boolean => this.maze.isHedge(gx, gz) || this.doors.isCellBlocked(gx, gz);

  /** Обновить анимацию раздвижных дверей (выхода и порталов) и синхронизировать их 3D-вид. */
  updateDoors(dt: number): void {
    this.doors.update(dt);
    this.portals.update(dt);
    this.doorsVisual.sync();
    this.portalsVisual.sync(dt);
  }

  /** Мгновенно перерисовать табло дверей после ввода клавиш. */
  syncDoors(): void {
    this.doorsVisual.sync();
    this.portalsVisual.sync(0);
  }

  /** Траектория 3D-поездки камеры внутри выбранной пластиковой трубы. */
  rideTrackFor(door: PortalDoorState): TubeRideTrack | undefined {
    return this.portalsVisual.rideTrackFor(door);
  }

  /** Включить или выключить отображение полной трубы на время пролёта внутри неё. */
  setActiveTubeRide(door: PortalDoorState | undefined): void {
    this.portalsVisual.setActiveRide(door);
  }

  /** Старт и направление взгляда (yaw: 0 — север, 90 — восток). */
  startPose(): { x: number; z: number; yaw: number } {
    return { ...tileCenter(this.maze.start), yaw: facingToYaw(startFacing(this.maze)) };
  }

  /** Обновить позицию камеры теней вслед за игроком. */
  updateFocus(x: number, z: number): void {
    this.lighting.update(x, z);
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.group.removeFromParent();
  }

  private addMesh(geometry: THREE.BufferGeometry, material: THREE.Material, castShadow: boolean): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.owned.push(geometry);
    return mesh;
  }
}
