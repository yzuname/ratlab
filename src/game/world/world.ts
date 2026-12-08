// Сборка 3D-сцены: картонный лабиринт на столе, лаборатория вокруг, подсказки, двери, трубы и свет.

import * as THREE from 'three';

import type { Circle } from '../../core/collision.ts';
import { createExitDoors, isPassable, updateLock, type ExitDoor } from '../../core/doors.ts';
import { createTaskDeck, startFacing, type TrainingFactor } from '../../core/hints.ts';
import type { Maze } from '../../core/maze.ts';
import { createTubeDoors, type Door, type TubeDoor } from '../../core/tubes.ts';
import { findWallMaps } from '../../core/wallMaps.ts';
import { TILE as T } from '../config.ts';
import { buildCardboardWalls } from './cardboard.ts';
import { facingToYaw, tileCenter } from './coords.ts';
import { ExitDoorsVisual } from './exitDoor.ts';
import { buildTableSurroundings, buildTabletop } from './ground.ts';
import { buildLabRoom } from './labRoom.ts';
import { LabLighting } from './lighting.ts';
import { buildCheese, buildExitSigns, buildHints } from './props.ts';
import { disposeTree, mesh } from './scene.ts';
import {
  cardboardTopTextures, cardboardWallAtlas, labCeilingTexture, labTableTextures, labWallTexture, type TexturePair,
} from './textures.ts';
import { TubeDoorsVisual } from './tubeDoor.ts';
import type { TubeRideTrack } from './tubeRide.ts';
import { buildWallMaps } from './wallMap.ts';

/** Общие на всё время работы ресурсы: процедурные текстуры и материалы картона, стола и лаборатории. */
export class SharedResources {
  readonly cardboardWall: THREE.MeshStandardMaterial;
  readonly cardboardTop: THREE.MeshStandardMaterial;
  readonly table: THREE.MeshStandardMaterial;
  readonly stand: THREE.MeshStandardMaterial;
  readonly labCeiling: THREE.CanvasTexture;
  readonly labWall: THREE.CanvasTexture;
  readonly anisotropy: number;
  readonly maxTextureSize: number;
  readonly materials: ReadonlySet<THREE.Material>;

  constructor(renderer: THREE.WebGLRenderer) {
    this.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.maxTextureSize = renderer.capabilities.maxTextureSize;
    this.labCeiling = labCeilingTexture(this.anisotropy);
    this.labWall = labWallTexture(this.anisotropy);

    const textured = (pair: TexturePair, normalScale: number, roughness: number, metalness = 0) =>
      new THREE.MeshStandardMaterial({
        map: pair.color,
        normalMap: pair.normal,
        normalScale: new THREE.Vector2(normalScale, normalScale),
        vertexColors: true,
        roughness,
        metalness,
      });
    this.cardboardWall = textured(cardboardWallAtlas(this.anisotropy), 0.85, 0.92);
    this.cardboardTop = textured(cardboardTopTextures(this.anisotropy), 0.9, 0.88);
    this.table = textured(labTableTextures(this.anisotropy), 0.35, 0.58, 0.04);
    this.stand = new THREE.MeshStandardMaterial({ color: 0xc2d0dc, vertexColors: true, roughness: 0.45, metalness: 0.12 });
    this.materials = new Set([this.cardboardWall, this.cardboardTop, this.table, this.stand]);
  }

  dispose(): void {
    this.labCeiling.dispose();
    this.labWall.dispose();
    for (const m of this.materials as ReadonlySet<THREE.MeshStandardMaterial>) {
      m.map?.dispose();
      m.normalMap?.dispose();
      m.dispose();
    }
  }
}

export class LabWorld {
  readonly group = new THREE.Group();
  readonly stands: Circle[];   // стойки карточек — препятствия для крысы
  readonly exitDoors: ExitDoor[];
  readonly tubeDoors: TubeDoor[];
  readonly doors: Door[];
  private readonly maze: Maze;
  private readonly shared: ReadonlySet<THREE.Material>;
  private readonly exitVisual: ExitDoorsVisual;
  private readonly tubeVisual: TubeDoorsVisual;
  private readonly lighting: LabLighting;

  /** rand задаёт примеры на карточках и дверях; factor ограничивает таблицу умножения одной цифрой. */
  constructor(maze: Maze, res: SharedResources, rand: () => number, factor?: TrainingFactor) {
    this.maze = maze;
    this.shared = res.materials;

    const cardboard = buildCardboardWalls(maze);
    const nextTask = createTaskDeck(rand, factor);
    const hints = buildHints(maze, res.stand, res.anisotropy, rand, nextTask);
    const mapSpots = findWallMaps(maze);
    this.stands = hints.stands;
    this.exitDoors = createExitDoors(maze, rand, T, nextTask);
    this.tubeDoors = createTubeDoors(maze, mapSpots, rand, T, nextTask);
    this.doors = [...this.exitDoors, ...this.tubeDoors];
    this.exitVisual = new ExitDoorsVisual(this.exitDoors, res.anisotropy);
    this.tubeVisual = new TubeDoorsVisual(this.tubeDoors, res.anisotropy);
    this.lighting = new LabLighting(maze.width * T, maze.height * T, res.maxTextureSize);

    this.group.add(
      mesh(cardboard.walls, res.cardboardWall, 'both'),
      mesh(cardboard.tops, res.cardboardTop, 'both'),
      mesh(buildTabletop(maze), res.table, 'receive'),
      buildTableSurroundings(maze),
      buildLabRoom(maze, res.labCeiling, res.labWall),
      buildExitSigns(maze, res.anisotropy),
      buildCheese(maze),
      hints.group,
      buildWallMaps(maze, mapSpots, res.stand, res.anisotropy),
      this.exitVisual.group,
      this.tubeVisual.group,
      this.lighting.group,
    );
  }

  /** Стена или закрытая дверь шлюза в клетке (col, row). */
  isSolid = (col: number, row: number): boolean =>
    this.maze.isWall(col, row) || this.exitDoors.some((d) => d.cell.col === col && d.cell.row === row && !isPassable(d));

  updateDoors(dt: number): void {
    for (const door of this.doors) updateLock(door, dt);
    this.exitVisual.sync();
    this.tubeVisual.sync(dt);
  }

  startTubeRide(door: TubeDoor): TubeRideTrack {
    return this.tubeVisual.startRide(door);
  }

  endTubeRide(): void {
    this.tubeVisual.endRide();
  }

  /** Старт и направление взгляда (yaw: 0 — север, 90 — восток). */
  startPose(): { x: number; z: number; yaw: number } {
    return { ...tileCenter(this.maze.start), yaw: facingToYaw(startFacing(this.maze)) };
  }

  /** Область теней следует за точкой (x, z). */
  updateFocus(x: number, z: number): void {
    this.lighting.update(x, z);
  }

  dispose(): void {
    disposeTree(this.group, this.shared);
  }
}
