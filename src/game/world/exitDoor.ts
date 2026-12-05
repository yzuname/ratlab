// 3D-визуал раздвижной двери-шлюза на выходе: две металлические створки в стиле
// космического корабля с электронным табло примера на умножение и плавным раздвижением.

import * as THREE from 'three';

import { doorInnerFace, type ExitDoorManager, type ExitDoorState } from '../../core/exitDoor.ts';
import type { Maze } from '../../core/maze.ts';
import { TILE as T } from '../config.ts';
import { EXIT_ARCH_BOTTOM } from './cardboard.ts';
import type { Disposable } from './props.ts';

const DOOR_PX_W = 512;
const DOOR_PX_H = 544;
const LEAF_W = T / 2;
const LEAF_H = EXIT_ARCH_BOTTOM;
const LEAF_DEPTH = 0.14;
const DOOR_INSET = 0.22;   // отступ от внутренней грани проёма внутрь толщины внешней стены
const SLIDE_DIST = 0.96;   // створки уезжают внутрь боковых картонных стен
const FONT = "'Segoe UI', system-ui, Arial, sans-serif";

function halfPlane(w: number, h: number, u0: number, u1: number): THREE.PlaneGeometry {
  const geom = new THREE.PlaneGeometry(w, h);
  const uv = geom.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, uv.getX(i) < 0.5 ? u0 : u1);
  }
  uv.needsUpdate = true;
  return geom;
}

function drawHazardBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#f5c73d';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1b2436';
  for (let sx = x - h; sx < x + w + h; sx += 36) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + 18, y + h);
    ctx.lineTo(sx + 18 + h * 0.6, y);
    ctx.lineTo(sx + h * 0.6, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Отрисовать фасад раздвижной двери-шлюза с текущим примером и статусом замка. */
function renderDoorCanvas(ctx: CanvasRenderingContext2D, door: ExitDoorState): void {
  const W = DOOR_PX_W;
  const H = DOOR_PX_H;
  const unlocked = door.state !== 'locked';
  const wrong = door.feedback === 'wrong';

  // Основа створок — тёмно-стальные бронепанели космического шлюза
  ctx.fillStyle = '#2d445f';
  ctx.fillRect(0, 0, W, H);

  // Рельефные секции на левой и правой створках
  ctx.fillStyle = '#385475';
  ctx.fillRect(16, 18, W / 2 - 28, H - 86);
  ctx.fillRect(W / 2 + 12, 18, W / 2 - 28, H - 86);
  ctx.strokeStyle = '#19293d';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 18, W / 2 - 28, H - 86);
  ctx.strokeRect(W / 2 + 12, 18, W / 2 - 28, H - 86);

  // Декоративные заклёпки по углам панелей
  ctx.fillStyle = '#6f90b0';
  const rivets: [number, number][] = [
    [32, 34], [W / 2 - 28, 34], [W / 2 + 28, 34], [W - 32, 34],
    [32, 120], [W - 32, 120], [32, 434], [W - 32, 434],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Жёлто-чёрная предупредительная полоса внизу
  drawHazardBar(ctx, 0, H - 48, W, 48);
  ctx.strokeStyle = '#152030';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, H - 48);
  ctx.lineTo(W, H - 48);
  ctx.stroke();

  // Центральный стык раздвижных створок
  ctx.fillStyle = '#132030';
  ctx.fillRect(W / 2 - 5, 0, 10, H - 48);
  ctx.strokeStyle = '#55799c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, 0);
  ctx.lineTo(W / 2 - 6, H - 48);
  ctx.moveTo(W / 2 + 6, 0);
  ctx.lineTo(W / 2 + 6, H - 48);
  ctx.stroke();

  // Электронное табло замка по центру на уровне глаз крысы
  const sx = 46;
  const sy = 148;
  const sw = W - sx * 2;
  const sh = 248;

  ctx.fillStyle = '#0f1d30';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = unlocked ? '#4be38a' : wrong ? '#ff645c' : '#63e6ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(sx, sy, sw, sh);

  // Верхняя строка статуса + светодиод
  ctx.fillStyle = unlocked ? '#133a2a' : wrong ? '#3e1a1e' : '#182d47';
  ctx.fillRect(sx + 3, sy + 3, sw - 6, 46);

  const ledColor = unlocked ? '#4be38a' : wrong ? '#ff5952' : '#ff9f43';
  ctx.fillStyle = ledColor;
  ctx.beginPath();
  ctx.arc(sx + 30, sy + 26, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = unlocked ? '#9bffc4' : wrong ? '#ffb0ab' : '#9be7f5';
  ctx.font = `800 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const statusText = unlocked ? 'ШЛЮЗ ОТКРЫТ' : wrong ? 'НЕВЕРНЫЙ КОД' : 'КОДОВЫЙ ЗАМОК';
  ctx.fillText(statusText, W / 2 + 8, sy + 27);

  // Пример на умножение (крупно и контрастно)
  const expr = door.task.question.replace(/\s*=\s*\?$/, '');
  const shown = unlocked
    ? `${expr} = ${door.task.answer}`
    : `${expr} = ?`;
  ctx.fillStyle = unlocked ? '#b8ffd6' : '#fff7cf';
  ctx.font = `800 66px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shown, W / 2, sy + 114);

  // Окошко ввода ответа под примером
  const bx = sx + 88;
  const by = sy + 162;
  const bw = sw - 176;
  const bh = 64;
  ctx.fillStyle = unlocked ? '#133827' : wrong ? '#3a161a' : '#091320';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = unlocked ? '#4be38a' : wrong ? '#ff645c' : '#4fa8c9';
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, bw, bh);

  ctx.fillStyle = unlocked ? '#6cffaa' : wrong ? '#ff9891' : '#ffffff';
  ctx.font = `800 42px ${FONT}`;
  const boxText = unlocked
    ? `✓ ${door.task.answer}`
    : door.input.length > 0
      ? door.input
      : '— —';
  ctx.fillText(boxText, W / 2, by + bh / 2 + 2);
}

interface DoorVisualEntry {
  door: ExitDoorState;
  leftLeaf: THREE.Group;
  rightLeaf: THREE.Group;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  signature: string;
}

export class ExitDoorsVisual implements Disposable {
  readonly group = new THREE.Group();
  private readonly entries: DoorVisualEntry[] = [];
  private readonly owned: Disposable[] = [];

  constructor(maze: Maze, manager: ExitDoorManager, anisotropy: number) {
    if (manager.doors.length === 0) return;

    const leafBoxGeom = new THREE.BoxGeometry(LEAF_W, LEAF_H, LEAF_DEPTH);
    const leftFaceGeom = halfPlane(LEAF_W, LEAF_H, 0, 0.5);
    const rightFaceGeom = halfPlane(LEAF_W, LEAF_H, 0.5, 1);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x2a4059,
      roughness: 0.55,
      metalness: 0.25,
    });
    this.owned.push(leafBoxGeom, leftFaceGeom, rightFaceGeom, bodyMat);

    for (const door of manager.doors) {
      const face = doorInnerFace(maze, door.cell, T);
      const doorGroup = new THREE.Group();
      doorGroup.position.set(face.x - face.nx * DOOR_INSET, 0, face.z - face.nz * DOOR_INSET);
      doorGroup.rotation.y = Math.atan2(face.nx, face.nz);

      const canvas = document.createElement('canvas');
      canvas.width = DOOR_PX_W;
      canvas.height = DOOR_PX_H;
      const ctx = canvas.getContext('2d')!;
      renderDoorCanvas(ctx, door);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = anisotropy;

      const faceMat = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.62,
        metalness: 0.08,
        emissive: 0xffffff,
        emissiveMap: texture,
        emissiveIntensity: 0.24,
      });
      this.owned.push(texture, faceMat);

      const makeLeaf = (xCenter: number, faceGeom: THREE.PlaneGeometry): THREE.Group => {
        const leaf = new THREE.Group();
        leaf.position.set(xCenter, LEAF_H / 2, 0);

        const body = new THREE.Mesh(leafBoxGeom, bodyMat);
        body.castShadow = true;
        body.receiveShadow = true;
        leaf.add(body);

        const front = new THREE.Mesh(faceGeom, faceMat);
        front.position.z = LEAF_DEPTH / 2 + 0.003;
        front.receiveShadow = true;
        leaf.add(front);

        return leaf;
      };

      const leftLeaf = makeLeaf(-LEAF_W / 2, leftFaceGeom);
      const rightLeaf = makeLeaf(LEAF_W / 2, rightFaceGeom);
      doorGroup.add(leftLeaf, rightLeaf);
      this.group.add(doorGroup);

      this.entries.push({
        door,
        leftLeaf,
        rightLeaf,
        ctx,
        texture,
        signature: this.signatureOf(door),
      });
    }
  }

  /** Синхронизировать положение створок и текстуру табло с состоянием дверей. */
  sync(): void {
    for (const e of this.entries) {
      const p = e.door.openProgress;
      // Плавное ускорение и торможение раздвижных створок (smoothstep)
      const slide = p * p * (3 - 2 * p) * SLIDE_DIST;
      e.leftLeaf.position.x = -LEAF_W / 2 - slide;
      e.rightLeaf.position.x = LEAF_W / 2 + slide;

      const sig = this.signatureOf(e.door);
      if (sig !== e.signature) {
        e.signature = sig;
        renderDoorCanvas(e.ctx, e.door);
        e.texture.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.group.removeFromParent();
  }

  private signatureOf(door: ExitDoorState): string {
    return `${door.state}|${door.input}|${door.feedback}`;
  }
}
