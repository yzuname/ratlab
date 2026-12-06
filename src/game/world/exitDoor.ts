// Раздвижная дверь-шлюз на выходе: две стальные створки в стиле космического корабля
// с электронным табло кодового замка.

import * as THREE from 'three';

import type { ExitDoor } from '../../core/doors.ts';
import { TILE as T } from '../config.ts';
import { circle, drawHazard, polyline } from './canvas.ts';
import { EXIT_ARCH_BOTTOM } from './cardboard.ts';
import { doorFacade, drawLockScreen, type LockScreenStyle } from './doorScreen.ts';
import { litMaterial, mesh } from './scene.ts';

const PX_W = 512;
const PX_H = 544;
const LEAF_W = T / 2;
const LEAF_H = EXIT_ARCH_BOTTOM;
const LEAF_DEPTH = 0.14;
const DOOR_INSET = 0.22;   // отступ от внутренней грани проёма в толщину наружной стены
const SLIDE_DIST = 0.96;   // створки уезжают внутрь боковых стен

const SCREEN: LockScreenStyle = {
  accent: '#63e6ff', led: '#ff9f43', text: '#9be7f5', lockedLabel: 'КОДОВЫЙ ЗАМОК', openLabel: 'ШЛЮЗ ОТКРЫТ',
};

/** Половина фасада: плоскость створки с UV от u0 до u1 общей текстуры. */
function halfPlane(u0: number, u1: number): THREE.PlaneGeometry {
  const geom = new THREE.PlaneGeometry(LEAF_W, LEAF_H);
  const uv = geom.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) < 0.5 ? u0 : u1);
  return geom;
}

function paintDoor(ctx: CanvasRenderingContext2D, door: ExitDoor): void {
  const W = PX_W;
  const H = PX_H;

  // Бронепанели створок.
  ctx.fillStyle = '#2d445f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#385475';
  ctx.strokeStyle = '#19293d';
  ctx.lineWidth = 4;
  for (const x of [16, W / 2 + 12]) {
    ctx.fillRect(x, 18, W / 2 - 28, H - 86);
    ctx.strokeRect(x, 18, W / 2 - 28, H - 86);
  }
  ctx.fillStyle = '#6f90b0';
  for (const [x, y] of [[32, 34], [W / 2 - 28, 34], [W / 2 + 28, 34], [W - 32, 34], [32, 120], [W - 32, 120], [32, 434], [W - 32, 434]]) {
    circle(ctx, x, y, 5);   // заклёпки
    ctx.fill();
  }

  drawHazard(ctx, 0, H - 48, W, 48);
  ctx.strokeStyle = '#152030';
  ctx.lineWidth = 4;
  polyline(ctx, [0, H - 48, W, H - 48]);
  ctx.stroke();

  // Стык створок.
  ctx.fillStyle = '#132030';
  ctx.fillRect(W / 2 - 5, 0, 10, H - 48);
  ctx.strokeStyle = '#55799c';
  ctx.lineWidth = 2;
  polyline(ctx, [W / 2 - 6, 0, W / 2 - 6, H - 48]);
  ctx.stroke();
  polyline(ctx, [W / 2 + 6, 0, W / 2 + 6, H - 48]);
  ctx.stroke();

  drawLockScreen(ctx, door, 142, SCREEN);
}

export class ExitDoorsVisual {
  readonly group = new THREE.Group();
  private readonly entries: { door: ExitDoor; left: THREE.Group; right: THREE.Group; refresh: () => void }[] = [];

  constructor(doors: readonly ExitDoor[], anisotropy: number) {
    const boxGeom = new THREE.BoxGeometry(LEAF_W, LEAF_H, LEAF_DEPTH);
    const leftFace = halfPlane(0, 0.5);
    const rightFace = halfPlane(0.5, 1);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a4059, roughness: 0.55, metalness: 0.25 });

    for (const door of doors) {
      const facade = doorFacade(door, PX_W, PX_H, anisotropy, (ctx) => paintDoor(ctx, door));
      const faceMat = litMaterial(facade.texture, 0.24, 0.62, 0.08);
      const leaf = (x: number, faceGeom: THREE.PlaneGeometry) => {
        const g = new THREE.Group();
        g.position.set(x, LEAF_H / 2, 0);
        g.add(mesh(boxGeom, bodyMat, 'both'), mesh(faceGeom, faceMat, 'receive', 0, 0, LEAF_DEPTH / 2 + 0.003));
        return g;
      };
      const left = leaf(-LEAF_W / 2, leftFace);
      const right = leaf(LEAF_W / 2, rightFace);

      const frame = new THREE.Group();
      frame.position.set(door.face.x - door.face.nx * DOOR_INSET, 0, door.face.z - door.face.nz * DOOR_INSET);
      frame.rotation.y = Math.atan2(door.face.nx, door.face.nz);
      frame.add(left, right);
      this.group.add(frame);
      this.entries.push({ door, left, right, refresh: facade.refresh });
    }
  }

  /** Положение створок и табло — по состоянию дверей. */
  sync(): void {
    for (const e of this.entries) {
      const p = e.door.openProgress;
      const slide = p * p * (3 - 2 * p) * SLIDE_DIST;   // smoothstep
      e.left.position.x = -LEAF_W / 2 - slide;
      e.right.position.x = LEAF_W / 2 + slide;
      e.refresh();
    }
  }
}
