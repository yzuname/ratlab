// 3D-визуал туннелей-труб ускоренного прохода в стиле лабиринта для хомяков из зоомагазина:
// - раздвижная дверца с кодовым замком на картонной стене
// - круглое гофрированное устье пластиковой трубы за створками
// - полупрозрачная цветная пластиковая труба с соединительными кольцами над стенами лабиринта
// - плавная 3D-анимация пролёта камеры от первого лица внутри трубы до точки прибытия.

import * as THREE from 'three';

import { portalWallFace, type PortalDoorManager, type PortalDoorState } from '../../core/portalDoors.ts';
import { EYE_HEIGHT, TILE as T } from '../config.ts';
import { dir3, tileCenter3 } from './coords.ts';
import type { Disposable } from './props.ts';

const DOOR_PX_W = 512;
const DOOR_PX_H = 640;
const PORTAL_W = 1.48;
const PORTAL_H = 1.96;
const FRAME_THICK = 0.085;
const FRAME_DEPTH = 0.12;
const TUBE_RADIUS = 0.44;
const FONT = "'Segoe UI', system-ui, Arial, sans-serif";

interface TubeTheme {
  readonly main: string;
  readonly hex: number;
  readonly ring: number;
  readonly ringCss: string;
  readonly dark: string;
  readonly light: string;
}

const TUBE_THEMES: readonly TubeTheme[] = [
  { main: '#24c4c4', hex: 0x24c4c4, ring: 0xff8c2b, ringCss: '#ff8c2b', dark: '#0f4d52', light: '#a8f7f7' },
  { main: '#ff8c2b', hex: 0xff8c2b, ring: 0x22c4b8, ringCss: '#22c4b8', dark: '#6b3309', light: '#ffd7ad' },
  { main: '#58c94c', hex: 0x58c94c, ring: 0xffc42e, ringCss: '#ffc42e', dark: '#1c5417', light: '#c8f7c2' },
  { main: '#ff5c8a', hex: 0xff5c8a, ring: 0x36c2ff, ringCss: '#36c2ff', dark: '#66152e', light: '#ffc7d8' },
  { main: '#3ca4ff', hex: 0x3ca4ff, ring: 0xff9b29, ringCss: '#ff9b29', dark: '#123b66', light: '#bde2ff' },
];

/** Рисует фасад раздвижной дверцы туннеля с кодовым замком на умножение. */
function renderTubeDoorCanvas(ctx: CanvasRenderingContext2D, door: PortalDoorState, theme: TubeTheme): void {
  const W = DOOR_PX_W;
  const H = DOOR_PX_H;
  const unlocked = door.state !== 'locked';
  const wrong = door.feedback === 'wrong';

  // Основа створок — цветной лабораторный пластик в тон трубы
  ctx.fillStyle = '#243a4d';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#2f4c63';
  ctx.fillRect(16, 18, W / 2 - 26, H - 84);
  ctx.fillRect(W / 2 + 10, 18, W / 2 - 26, H - 84);
  ctx.strokeStyle = '#142330';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 18, W / 2 - 26, H - 84);
  ctx.strokeRect(W / 2 + 10, 18, W / 2 - 26, H - 84);

  // Верхняя вывеска «ТРУБА · СРЕЗКА» в цвете трубы
  ctx.fillStyle = '#132433';
  ctx.fillRect(28, 28, W - 56, 78);
  ctx.strokeStyle = theme.main;
  ctx.lineWidth = 5;
  ctx.strokeRect(28, 28, W - 56, 78);

  ctx.fillStyle = theme.light;
  ctx.font = `800 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ТРУБА · СРЕЗКА', W / 2, 54);

  ctx.fillStyle = theme.ringCss;
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText(`ЭКОНОМИЯ: −${door.skipSteps} ШАГОВ`, W / 2, 88);

  // Нижняя сигнальная полоса в цветах пластиковой трубы
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, H - 46, W, 46);
  ctx.clip();
  ctx.fillStyle = theme.ringCss;
  ctx.fillRect(0, H - 46, W, 46);
  ctx.fillStyle = '#1a2736';
  for (let sx = -46; sx < W + 46; sx += 36) {
    ctx.beginPath();
    ctx.moveTo(sx, H);
    ctx.lineTo(sx + 18, H);
    ctx.lineTo(sx + 44, H - 46);
    ctx.lineTo(sx + 26, H - 46);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Центральный стык створок
  ctx.fillStyle = '#111e2b';
  ctx.fillRect(W / 2 - 5, 114, 10, H - 160);
  ctx.strokeStyle = '#5c85a3';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, 114);
  ctx.lineTo(W / 2 - 6, H - 46);
  ctx.moveTo(W / 2 + 6, 114);
  ctx.lineTo(W / 2 + 6, H - 46);
  ctx.stroke();

  // Электронное табло кодового замка на уровне глаз крысы
  const sx = 42;
  const sy = 198;
  const sw = W - sx * 2;
  const sh = 272;

  ctx.fillStyle = '#0e1b29';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = unlocked ? '#4be38a' : wrong ? '#ff645c' : theme.main;
  ctx.lineWidth = 6;
  ctx.strokeRect(sx, sy, sw, sh);

  ctx.fillStyle = unlocked ? '#133a2a' : wrong ? '#3e1a1e' : '#182f42';
  ctx.fillRect(sx + 3, sy + 3, sw - 6, 48);

  const ledColor = unlocked ? '#4be38a' : wrong ? '#ff5952' : theme.ringCss;
  ctx.fillStyle = ledColor;
  ctx.beginPath();
  ctx.arc(sx + 30, sy + 27, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = unlocked ? '#9bffc4' : wrong ? '#ffb0ab' : theme.light;
  ctx.font = `800 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const statusText = unlocked ? 'ТРУБА ОТКРЫТА' : wrong ? 'НЕВЕРНЫЙ КОД' : 'КОД ТУННЕЛЯ';
  ctx.fillText(statusText, W / 2 + 8, sy + 28);

  const expr = door.task.question.replace(/\s*=\s*\?$/, '');
  const shown = unlocked ? `${expr} = ${door.task.answer}` : `${expr} = ?`;
  ctx.fillStyle = unlocked ? '#b8ffd6' : '#fff7d4';
  ctx.font = `800 66px ${FONT}`;
  ctx.fillText(shown, W / 2, sy + 124);

  const bx = sx + 86;
  const by = sy + 178;
  const bw = sw - 172;
  const bh = 66;
  ctx.fillStyle = unlocked ? '#133827' : wrong ? '#3a161a' : '#08121c';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = unlocked ? '#4be38a' : wrong ? '#ff645c' : theme.main;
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

/** Текстура уходящей вглубь гофрированной пластиковой трубы (вид в открытое устье за дверцей). */
function makeTubeMouthTexture(theme: TubeTheme, anisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const cx = S / 2;
  const cy = S / 2;

  // Светлый тёплый просвет в глубине изогнутой пластиковой трубы
  const bg = ctx.createRadialGradient(cx + 22, cy - 28, 12, cx, cy, S * 0.5);
  bg.addColorStop(0, '#fffdf5');
  bg.addColorStop(0.22, theme.light);
  bg.addColorStop(0.58, theme.main);
  bg.addColorStop(1, theme.dark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Перспективные гофрированные рёбра трубы с изгибом вверх
  for (let i = 1; i <= 11; i++) {
    const t = i / 11;
    const r = S * (0.49 - t * 0.39);
    const ox = t * 24;
    const oy = -t * 32;

    // Тёмная канавка ребра
    ctx.strokeStyle = 'rgba(10, 26, 36, 0.38)';
    ctx.lineWidth = Math.max(2, (1 - t * 0.65) * 10);
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Глянцевый блик гребня
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = Math.max(1.5, (1 - t * 0.65) * 4);
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r - 4, -Math.PI * 0.82, -Math.PI * 0.12);
    ctx.stroke();

    // Овальные вентиляционные отверстия хомячьей трубы по бокам
    if (i % 2 === 1 && i <= 9) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      for (const a of [0.35, Math.PI - 0.35, -0.45, -Math.PI + 0.45]) {
        const hx = cx + ox + Math.cos(a) * (r - 8);
        const hy = cy + oy + Math.sin(a) * (r - 8);
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(2, 6 * (1 - t * 0.55)), Math.max(3, 12 * (1 - t * 0.55)), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Яркое соединительное кольцо внутри (как муфта хомячьих труб)
  ctx.strokeStyle = theme.ringCss;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx + 12, cy - 16, S * 0.27, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Повторяющаяся полупрозрачная текстура гофрированной пластиковой трубы (Habitrail-стиль):
 * цветные рёбра жёсткости, глянцевые полосы и прозрачные вентиляционные прорези.
 */
function makeRibbedTubeTexture(theme: TubeTheme, anisotropy: number): THREE.CanvasTexture {
  const W = 256; // вдоль оси трубы (u)
  const H = 256; // вокруг окружности трубы (v)
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Полупрозрачная пластиковая основа
  ctx.clearRect(0, 0, W, H);
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = theme.main;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1.0;

  // Гофрированные рёбра поперёк трубы (вдоль v)
  const ribs = 8;
  const step = W / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * step;
    const g = ctx.createLinearGradient(x, 0, x + step, 0);
    g.addColorStop(0, 'rgba(8, 22, 32, 0.34)');
    g.addColorStop(0.28, 'rgba(255, 255, 255, 0.28)');
    g.addColorStop(0.55, 'rgba(255, 255, 255, 0.04)');
    g.addColorStop(1, 'rgba(8, 22, 32, 0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, step, H);
  }

  // Продольный глянцевый блик пластика
  const sheen = ctx.createLinearGradient(0, 0, 0, H);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
  sheen.addColorStop(0.16, 'rgba(255, 255, 255, 0.04)');
  sheen.addColorStop(0.5, 'rgba(0, 0, 0, 0.14)');
  sheen.addColorStop(0.84, 'rgba(255, 255, 255, 0.04)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0.26)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // Прозрачные овальные вентиляционные отверстия (сквозь них виден лабиринт и лаборатория!)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < ribs; i += 2) {
    const cx = (i + 0.5) * step;
    for (const cy of [42, 128, 214]) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 6.5, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Тонкий ободок вокруг вентиляционных прорезей
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i < ribs; i += 2) {
    const cx = (i + 0.5) * step;
    for (const cy of [42, 128, 214]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 6.5, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Текстура коврика-площадки под выходным раструбом трубы на полу. */
function makeLandingMatTexture(theme: TubeTheme, anisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const c = S / 2;

  ctx.fillStyle = 'rgba(255, 255, 255, 0)';
  ctx.fillRect(0, 0, S, S);

  const grad = ctx.createRadialGradient(c, c, 12, c, c, c - 8);
  grad.addColorStop(0, `${theme.main}55`);
  grad.addColorStop(0.7, `${theme.main}26`);
  grad.addColorStop(1, `${theme.main}00`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c - 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = theme.ringCss;
  ctx.lineWidth = 7;
  ctx.setLineDash([22, 14]);
  ctx.beginPath();
  ctx.arc(c, c, c - 26, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Плоская створка, втягивающаяся в боковой паз рамы без растяжения и вылета за стену. */
function makePocketLeafGeometry(side: 'left' | 'right'): THREE.BufferGeometry {
  const geom = new THREE.PlaneGeometry(PORTAL_W / 2, PORTAL_H);
  updatePocketLeafGeometry(geom, side, 0);
  return geom;
}

function updatePocketLeafGeometry(geom: THREE.BufferGeometry, side: 'left' | 'right', slide: number): void {
  const halfW = PORTAL_W / 2;
  const vis = Math.max(0.001, (1 - slide) * halfW);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const uv = geom.attributes.uv as THREE.BufferAttribute;

  if (side === 'left') {
    const xL = -halfW;
    const xR = -halfW + vis;
    const uL = 0.5 * slide;
    const uR = 0.5;
    pos.setX(0, xL); pos.setX(2, xL);
    pos.setX(1, xR); pos.setX(3, xR);
    uv.setX(0, uL); uv.setX(2, uL);
    uv.setX(1, uR); uv.setX(3, uR);
  } else {
    const xL = halfW - vis;
    const xR = halfW;
    const uL = 0.5;
    const uR = 1.0 - 0.5 * slide;
    pos.setX(0, xL); pos.setX(2, xL);
    pos.setX(1, xR); pos.setX(3, xR);
    uv.setX(0, uL); uv.setX(2, uL);
    uv.setX(1, uR); uv.setX(3, uR);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
}

/** Строит плавную 3D-кривую трубы над картонными стенами от entryCell к targetCell. */
function buildTubeCurves(
  door: PortalDoorState,
  index: number,
): { overheadCurve: THREE.CatmullRomCurve3; rideCurve: THREE.CatmullRomCurve3 } {
  const entry = tileCenter3(door.entryCell);
  const target = tileCenter3(door.targetCell);
  const wallDir = dir3(door.facing);

  const delta = target.clone().sub(entry);
  const horizDist = Math.max(1, Math.hypot(delta.x, delta.z));
  const side = new THREE.Vector3(-delta.z / horizDist, 0, delta.x / horizDist);
  const wave = Math.min(1.3, horizDist * 0.1) * (index % 2 === 0 ? 1 : -1);
  // Разводим соседние трубы по высоте над стенами (WALL_HEIGHT = 3.1), чтобы не пересекались
  const archY = 4.35 + (index % 3) * 0.55;

  const pMid1 = entry.clone().lerp(target, 0.30).addScaledVector(side, wave).setY(archY);
  const pMid2 = entry.clone().lerp(target, 0.70).addScaledVector(side, -wave * 0.65).setY(archY + 0.22);

  const pEntryTop = entry.clone().setY(3.85);
  const pTargetTop = target.clone().setY(3.85);

  // Видимая всегда над стенами часть трубы (от верхней кромки дверцы до раструба над точкой прибытия)
  const pDoorTop = entry.clone().addScaledVector(wallDir, 0.52).setY(PORTAL_H + 0.18);
  const pExitNozzle = target.clone().setY(2.18);
  const overheadCurve = new THREE.CatmullRomCurve3(
    [pDoorTop, pEntryTop, pMid1, pMid2, pTargetTop, pExitNozzle],
    false,
    'catmullrom',
    0.45,
  );

  // Полная траектория поездки камеры внутри трубы (строго в открытом воздухе над клетками и стенами)
  const pRideStart = entry.clone().addScaledVector(wallDir, 0.36).setY(EYE_HEIGHT + 0.04);
  const pRideRise = entry.clone().addScaledVector(wallDir, 0.12).setY(2.35);
  const pRideDrop = target.clone().setY(2.35);
  const pRideEnd = target.clone().setY(EYE_HEIGHT);
  const rideCurve = new THREE.CatmullRomCurve3(
    [pRideStart, pRideRise, pEntryTop, pMid1, pMid2, pTargetTop, pRideDrop, pRideEnd],
    false,
    'catmullrom',
    0.45,
  );

  return { overheadCurve, rideCurve };
}

/** Предвычисленные параллельно-перенесённые кадры камеры вдоль кривой трубы (без кувырков и gimbal lock). */
export class TubeRideTrack {
  readonly duration: number;
  private readonly points: THREE.Vector3[];
  private readonly forwards: THREE.Vector3[];
  private readonly ups: THREE.Vector3[];
  private readonly endForward: THREE.Vector3;

  constructor(curve: THREE.CatmullRomCurve3, targetFacing: THREE.Vector3) {
    const steps = 96;
    const len = curve.getLength();
    this.duration = Math.max(1.55, Math.min(2.35, 0.85 + len * 0.055));
    this.points = curve.getSpacedPoints(steps);
    this.endForward = targetFacing.clone().normalize();

    const worldUp = new THREE.Vector3(0, 1, 0);
    const forwards: THREE.Vector3[] = [];
    const ups: THREE.Vector3[] = [];

    for (let i = 0; i <= steps; i++) {
      const prev = this.points[Math.max(0, i - 1)];
      const next = this.points[Math.min(steps, i + 1)];
      forwards.push(next.clone().sub(prev).normalize());
    }

    // Начальный вектор «вверх» на старте траектории
    const initRight = new THREE.Vector3().crossVectors(forwards[0], worldUp);
    if (initRight.lengthSq() < 1e-4) {
      initRight.crossVectors(this.endForward, worldUp);
    }
    initRight.normalize();
    let curUp = new THREE.Vector3().crossVectors(initRight, forwards[0]).normalize();
    ups.push(curUp.clone());

    const q = new THREE.Quaternion();
    const stableUp = new THREE.Vector3();
    for (let i = 1; i <= steps; i++) {
      q.setFromUnitVectors(forwards[i - 1], forwards[i]);
      curUp = curUp.clone().applyQuaternion(q).normalize();

      // На горизонтальном участке мягко выравниваем горизонт вверх, чтобы камера не заваливалась
      const horiz = 1 - Math.abs(forwards[i].y);
      if (horiz > 0.25) {
        stableUp.copy(worldUp).addScaledVector(forwards[i], -worldUp.dot(forwards[i]));
        if (stableUp.lengthSq() > 1e-4) {
          stableUp.normalize();
          curUp.lerp(stableUp, horiz * 0.14).normalize();
        }
      }
      ups.push(curUp.clone());
    }

    this.forwards = forwards;
    this.ups = ups;
  }

  /** Положение и ориентация камеры на доле пути u ∈ [0, 1]. */
  applyToCamera(camera: THREE.PerspectiveCamera, u: number): { x: number; z: number } {
    const clamped = Math.max(0, Math.min(1, u));
    // Плавный разгон при входе в трубу и мягкое торможение при выкатывании
    const eased = clamped < 0.5
      ? 2 * clamped * clamped
      : 1 - ((-2 * clamped + 2) ** 2) / 2;

    const maxIdx = this.points.length - 1;
    const f = eased * maxIdx;
    const i0 = Math.min(maxIdx - 1, Math.floor(f));
    const i1 = i0 + 1;
    const frac = f - i0;

    const pos = this.points[i0].clone().lerp(this.points[i1], frac);
    const fwd = this.forwards[i0].clone().lerp(this.forwards[i1], frac).normalize();
    const up = this.ups[i0].clone().lerp(this.ups[i1], frac).normalize();

    // В самом конце поездки плавно выравниваем взгляд горизонтально по коридору назначения
    if (clamped > 0.80) {
      const k = (clamped - 0.80) / 0.20;
      const s = k * k * (3 - 2 * k);
      fwd.lerp(this.endForward, s).normalize();
      up.lerp(new THREE.Vector3(0, 1, 0), s).normalize();
    }

    camera.position.copy(pos);
    camera.up.copy(up);
    camera.lookAt(pos.x + fwd.x, pos.y + fwd.y, pos.z + fwd.z);
    return { x: pos.x, z: pos.z };
  }
}

interface PortalVisualEntry {
  door: PortalDoorState;
  leftGeom: THREE.BufferGeometry;
  rightGeom: THREE.BufferGeometry;
  leftMesh: THREE.Mesh;
  rightMesh: THREE.Mesh;
  overheadMesh: THREE.Mesh;
  rideMesh: THREE.Mesh;
  mouthMat: THREE.MeshStandardMaterial;
  track: TubeRideTrack;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  signature: string;
  lastSlide: number;
}

export class PortalDoorsVisual implements Disposable {
  readonly group = new THREE.Group();
  private readonly entries: PortalVisualEntry[] = [];
  private readonly byDoor = new Map<PortalDoorState, PortalVisualEntry>();
  private readonly owned: Disposable[] = [];
  private glowTime = 0;

  constructor(manager: PortalDoorManager, anisotropy: number) {
    if (manager.doors.length === 0) return;

    const pillarGeom = new THREE.BoxGeometry(FRAME_THICK, PORTAL_H + FRAME_THICK, FRAME_DEPTH);
    const lintelGeom = new THREE.BoxGeometry(PORTAL_W + FRAME_THICK * 2, FRAME_THICK, FRAME_DEPTH);
    const backplateGeom = new THREE.PlaneGeometry(PORTAL_W - 0.02, PORTAL_H - 0.02);
    const mouthDiscGeom = new THREE.CircleGeometry(0.56, 32);
    const mouthCollarGeom = new THREE.TorusGeometry(0.57, 0.075, 14, 32);
    const tabGeom = new THREE.BoxGeometry(0.11, 0.14, 0.14);
    const ringGeom = new THREE.TorusGeometry(TUBE_RADIUS + 0.035, 0.052, 10, 22);
    const padGeom = new THREE.PlaneGeometry(1.24, 1.24);
    padGeom.rotateX(-Math.PI / 2);

    const backplateMat = new THREE.MeshStandardMaterial({
      color: 0x162533,
      roughness: 0.72,
      metalness: 0.18,
    });

    this.owned.push(
      pillarGeom, lintelGeom, backplateGeom, mouthDiscGeom, mouthCollarGeom,
      tabGeom, ringGeom, padGeom, backplateMat,
    );

    const zAxis = new THREE.Vector3(0, 0, 1);

    manager.doors.forEach((door, index) => {
      const theme = TUBE_THEMES[index % TUBE_THEMES.length];
      const face = portalWallFace(door, T);
      const portalGroup = new THREE.Group();
      portalGroup.position.set(face.x, 0, face.z);
      portalGroup.rotation.y = Math.atan2(face.nx, face.nz);

      const frameMat = new THREE.MeshStandardMaterial({
        color: theme.hex,
        roughness: 0.35,
        metalness: 0.08,
      });
      const ringMat = new THREE.MeshStandardMaterial({
        color: theme.ring,
        roughness: 0.32,
        metalness: 0.08,
      });
      this.owned.push(frameMat, ringMat);

      // Рама дверцы в цвете пластиковой трубы
      const leftPillar = new THREE.Mesh(pillarGeom, frameMat);
      leftPillar.position.set(-PORTAL_W / 2 - FRAME_THICK / 2, (PORTAL_H + FRAME_THICK) / 2, FRAME_DEPTH / 2);
      leftPillar.castShadow = true;
      leftPillar.receiveShadow = true;

      const rightPillar = new THREE.Mesh(pillarGeom, frameMat);
      rightPillar.position.set(PORTAL_W / 2 + FRAME_THICK / 2, (PORTAL_H + FRAME_THICK) / 2, FRAME_DEPTH / 2);
      rightPillar.castShadow = true;
      rightPillar.receiveShadow = true;

      const topBar = new THREE.Mesh(lintelGeom, frameMat);
      topBar.position.set(0, PORTAL_H + FRAME_THICK / 2, FRAME_DEPTH / 2);
      topBar.castShadow = true;
      topBar.receiveShadow = true;

      // Тёмная задняя панель ниши и круглое устье гофрированной хомячьей трубы внутри!
      const backplate = new THREE.Mesh(backplateGeom, backplateMat);
      backplate.position.set(0, PORTAL_H / 2, 0.015);

      const mouthTex = makeTubeMouthTexture(theme, anisotropy);
      const mouthMat = new THREE.MeshStandardMaterial({
        map: mouthTex,
        roughness: 0.3,
        emissive: 0xffffff,
        emissiveMap: mouthTex,
        emissiveIntensity: 0.34,
      });
      this.owned.push(mouthTex, mouthMat);

      const mouthCenterY = 0.96;
      const mouthDisc = new THREE.Mesh(mouthDiscGeom, mouthMat);
      mouthDisc.position.set(0, mouthCenterY, 0.026);

      // Пластиковая соединительная муфта вокруг устья с защёлками (как у труб для хомяков)
      const mouthCollar = new THREE.Mesh(mouthCollarGeom, ringMat);
      mouthCollar.position.set(0, mouthCenterY, 0.048);
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const tab = new THREE.Mesh(tabGeom, ringMat);
        tab.position.set(Math.cos(a) * 0.62, mouthCenterY + Math.sin(a) * 0.62, 0.045);
        tab.rotation.z = a;
        portalGroup.add(tab);
      }

      // Две раздвижные створки с кодовым замком
      const canvas = document.createElement('canvas');
      canvas.width = DOOR_PX_W;
      canvas.height = DOOR_PX_H;
      const ctx = canvas.getContext('2d')!;
      renderTubeDoorCanvas(ctx, door, theme);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = anisotropy;

      const leafMat = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.56,
        metalness: 0.1,
        emissive: 0xffffff,
        emissiveMap: texture,
        emissiveIntensity: 0.24,
      });

      const leftGeom = makePocketLeafGeometry('left');
      const rightGeom = makePocketLeafGeometry('right');
      this.owned.push(texture, leafMat, leftGeom, rightGeom);

      const leftMesh = new THREE.Mesh(leftGeom, leafMat);
      leftMesh.position.set(0, PORTAL_H / 2, FRAME_DEPTH * 0.85);
      leftMesh.receiveShadow = true;

      const rightMesh = new THREE.Mesh(rightGeom, leafMat);
      rightMesh.position.set(0, PORTAL_H / 2, FRAME_DEPTH * 0.85);
      rightMesh.receiveShadow = true;

      portalGroup.add(leftPillar, rightPillar, topBar, backplate, mouthDisc, mouthCollar, leftMesh, rightMesh);
      this.group.add(portalGroup);

      // 3D полупрозрачная гофрированная пластиковая труба, перекинутая над картонными стенами!
      const { overheadCurve, rideCurve } = buildTubeCurves(door, index);
      const overheadLen = overheadCurve.getLength();
      const rideLen = rideCurve.getLength();

      const tubeTexOverhead = makeRibbedTubeTexture(theme, anisotropy);
      tubeTexOverhead.repeat.set(Math.max(4, Math.round(overheadLen / 1.5)), 1);
      const tubeMatOverhead = new THREE.MeshStandardMaterial({
        map: tubeTexOverhead,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
        depthWrite: false,
        roughness: 0.24,
        metalness: 0.04,
      });

      const tubeTexRide = makeRibbedTubeTexture(theme, anisotropy);
      tubeTexRide.repeat.set(Math.max(5, Math.round(rideLen / 1.4)), 1);
      const tubeMatRide = new THREE.MeshStandardMaterial({
        map: tubeTexRide,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
        roughness: 0.22,
        metalness: 0.04,
        emissive: theme.hex,
        emissiveIntensity: 0.18,
      });

      const overheadGeom = new THREE.TubeGeometry(overheadCurve, 56, TUBE_RADIUS, 16, false);
      const rideGeom = new THREE.TubeGeometry(rideCurve, 76, TUBE_RADIUS, 18, false);
      this.owned.push(tubeTexOverhead, tubeMatOverhead, tubeTexRide, tubeMatRide, overheadGeom, rideGeom);

      const overheadMesh = new THREE.Mesh(overheadGeom, tubeMatOverhead);
      const rideMesh = new THREE.Mesh(rideGeom, tubeMatRide);
      rideMesh.visible = false;
      this.group.add(overheadMesh, rideMesh);

      // Цветные соединительные кольца-муфты вдоль всей трубы (как у сборных хомячьих труб)
      const ringCount = Math.max(4, Math.floor(overheadLen / 2.6));
      for (let r = 0; r <= ringCount; r++) {
        const u = r / ringCount;
        const pos = overheadCurve.getPointAt(u);
        const tan = overheadCurve.getTangentAt(u).normalize();
        const ring = new THREE.Mesh(ringGeom, ringMat);
        ring.position.copy(pos);
        ring.quaternion.setFromUnitVectors(zAxis, tan);
        ring.castShadow = true;
        this.group.add(ring);
      }

      // Коврик-ориентир под выходным раструбом трубы на полу
      const padTex = makeLandingMatTexture(theme, anisotropy);
      const padMat = new THREE.MeshBasicMaterial({
        map: padTex,
        transparent: true,
        depthWrite: false,
      });
      this.owned.push(padTex, padMat);
      const pad = new THREE.Mesh(padGeom, padMat);
      const dest = tileCenter3(door.targetCell);
      pad.position.set(dest.x, 0.014, dest.z);
      this.group.add(pad);

      const track = new TubeRideTrack(rideCurve, dir3(door.targetFacing));
      const entry: PortalVisualEntry = {
        door,
        leftGeom,
        rightGeom,
        leftMesh,
        rightMesh,
        overheadMesh,
        rideMesh,
        mouthMat,
        track,
        ctx,
        texture,
        signature: this.signatureOf(door),
        lastSlide: 0,
      };
      this.entries.push(entry);
      this.byDoor.set(door, entry);
    });
  }

  /** Получить траекторию поездки камеры для конкретной трубы. */
  rideTrackFor(door: PortalDoorState): TubeRideTrack | undefined {
    return this.byDoor.get(door)?.track;
  }

  /** Переключить видимость полной трубы поездки на время пролёта камеры внутри неё. */
  setActiveRide(door: PortalDoorState | undefined): void {
    for (const e of this.entries) {
      const riding = e.door === door;
      e.rideMesh.visible = riding;
      e.overheadMesh.visible = !riding;
    }
  }

  /** Обновить раздвижение створок, мягкое свечение устья и табло дверей-труб. */
  sync(dt = 0): void {
    this.glowTime += dt;
    for (const e of this.entries) {
      const p = e.door.openProgress;
      const slide = p * p * (3 - 2 * p);
      if (Math.abs(slide - e.lastSlide) > 1e-4) {
        e.lastSlide = slide;
        const hidden = slide >= 0.995;
        e.leftMesh.visible = !hidden;
        e.rightMesh.visible = !hidden;
        if (!hidden) {
          updatePocketLeafGeometry(e.leftGeom, 'left', slide);
          updatePocketLeafGeometry(e.rightGeom, 'right', slide);
        }
      }

      if (p > 0.2) {
        e.mouthMat.emissiveIntensity = 0.34 + Math.sin(this.glowTime * 4.2) * 0.08;
      }

      const sig = this.signatureOf(e.door);
      if (sig !== e.signature) {
        e.signature = sig;
        const idx = this.entries.indexOf(e);
        renderTubeDoorCanvas(e.ctx, e.door, TUBE_THEMES[idx % TUBE_THEMES.length]);
        e.texture.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.group.removeFromParent();
  }

  private signatureOf(door: PortalDoorState): string {
    return `${door.state}|${door.input}|${door.feedback}`;
  }
}
