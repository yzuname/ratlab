// Настенные карты отсека (Canvas 2D → текстура + 3D-размещение на картонных стенах):
// показывают план всего лабиринта (верх карты — стена перед крысой), отметку «Вы здесь» и выход.

import * as THREE from 'three';

import { toScreen } from '../../core/hints.ts';
import { NORTH, cell, type Cell, type Maze } from '../../core/maze.ts';
import { findWallMaps, type WallMapSpot } from '../../core/wallMaps.ts';
import { DEG, TILE as T } from '../config.ts';
import { dir3, rightOf, tileCenter3 } from './coords.ts';
import { MeshBuilder, addBox, type V3 } from './meshBuilder.ts';
import type { Disposable, PropsResult } from './props.ts';

const MAP_PX = 640;
const MAP_W = 1.20;
const MAP_H = 1.20;
const BOARD_MARGIN = 0.032;
const BOARD_DEPTH = 0.018;
const MAP_HEIGHT = 1.12;
const FONT = "'Segoe UI', system-ui, Arial, sans-serif";

function drawTapeStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(235, 206, 134, 0.78)';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(145, 108, 52, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

/** Значок текущей позиции: красный маячок с белой стрелкой вверх (в сторону стены перед крысой). */
function drawHereMarker(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.2);
  glow.addColorStop(0, 'rgba(255, 76, 76, 0.55)');
  glow.addColorStop(1, 'rgba(255, 76, 76, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 132, 132, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ff4444';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.stroke();

  // Стрелка направления взгляда крысы (вверх — в стену с этой картой)
  const tr = r * 0.56;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - tr * 1.05);
  ctx.lineTo(x + tr * 0.85, y + tr * 0.72);
  ctx.lineTo(x, y + tr * 0.32);
  ctx.lineTo(x - tr * 0.85, y + tr * 0.72);
  ctx.closePath();
  ctx.fill();
}

/** Значок выхода (сыра): золотой маячок с треугольным ломтиком сыра. */
function drawExitMarker(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.3);
  glow.addColorStop(0, 'rgba(255, 212, 64, 0.62)');
  glow.addColorStop(1, 'rgba(255, 212, 64, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#14253d';
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.stroke();

  // Силуэт треугольного кусочка сыра внутри
  const cr = r * 0.62;
  ctx.fillStyle = '#14253d';
  ctx.beginPath();
  ctx.moveTo(x - cr * 0.8, y + cr * 0.55);
  ctx.lineTo(x + cr * 0.9, y + cr * 0.05);
  ctx.lineTo(x - cr * 0.55, y - cr * 0.7);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(x - cr * 0.22, y + cr * 0.08, Math.max(1.3, cr * 0.19), 0, Math.PI * 2);
  ctx.fill();
}

/** Мини-компас в шапке, показывающий направление на север на повёрнутой карте. */
function drawCompass(ctx: CanvasRenderingContext2D, cx: number, cy: number, facing: Cell): void {
  const n = toScreen(facing, NORTH);
  const angle = Math.atan2(n.y, n.x);
  ctx.save();
  ctx.translate(cx, cy);

  ctx.strokeStyle = 'rgba(155, 231, 245, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = '#ff6b6b';
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(2, -4.5);
  ctx.lineTo(2, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#9be7f5';
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(2, -3.5);
  ctx.lineTo(2, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#9be7f5';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('С', -23, 1);
  ctx.restore();
}

/** Генерирует текстуру настенной карты лабиринта, ориентированной по взгляду крысы на стену. */
export function wallMapTexture(maze: Maze, spot: WallMapSpot, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_PX;
  canvas.height = MAP_PX;
  const ctx = canvas.getContext('2d')!;

  // Тёмно-синий чертёж отсека (blueprint) с мелкой сеткой
  ctx.fillStyle = '#14253d';
  ctx.fillRect(0, 0, MAP_PX, MAP_PX);

  ctx.strokeStyle = 'rgba(110, 210, 245, 0.09)';
  ctx.lineWidth = 1;
  for (let i = 24; i < MAP_PX; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, MAP_PX);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(MAP_PX, i);
    ctx.stroke();
  }

  // Внешняя рамка чертежа
  const pad = 14;
  ctx.strokeStyle = '#4da6c9';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, pad, MAP_PX - pad * 2, MAP_PX - pad * 2);

  // Шапка карты
  const headerH = 52;
  ctx.fillStyle = '#0e1b2e';
  ctx.fillRect(pad + 2, pad + 2, MAP_PX - (pad + 2) * 2, headerH);
  ctx.strokeStyle = '#3d7d99';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad + 2, pad + 2 + headerH);
  ctx.lineTo(MAP_PX - pad - 2, pad + 2 + headerH);
  ctx.stroke();

  ctx.fillStyle = '#9be7f5';
  ctx.font = `800 24px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('КАРТА ОТСЕКА', pad + 22, pad + 2 + headerH / 2 + 1);
  drawCompass(ctx, MAP_PX - pad - 30, pad + 2 + headerH / 2, spot.facing);

  // Область схемы лабиринта
  const viewX = 28;
  const viewY = pad + headerH + 14;
  const viewW = MAP_PX - viewX * 2;
  const footerH = 60;
  const viewH = MAP_PX - pad - footerH - 12 - viewY;

  // Поворачиваем всю сетку лабиринта так, чтобы верх карты совпадал с направлением spot.facing.
  const corners = [
    toScreen(spot.facing, cell(0, 0)),
    toScreen(spot.facing, cell(maze.width - 1, 0)),
    toScreen(spot.facing, cell(0, maze.height - 1)),
    toScreen(spot.facing, cell(maze.width - 1, maze.height - 1)),
  ];
  const minX = Math.min(...corners.map((p) => p.x));
  const maxX = Math.max(...corners.map((p) => p.x));
  const minY = Math.min(...corners.map((p) => p.y));
  const maxY = Math.max(...corners.map((p) => p.y));
  const gridW = maxX - minX + 1;
  const gridH = maxY - minY + 1;

  const innerPad = 24;
  const cellPx = Math.min((viewW - innerPad * 2) / gridW, (viewH - innerPad * 2) / gridH);
  const mapW = gridW * cellPx;
  const mapH = gridH * cellPx;
  const mapX = viewX + (viewW - mapW) / 2;
  const mapY = viewY + (viewH - mapH) / 2;

  const cellTopLeft = (c: Cell) => {
    const p = toScreen(spot.facing, c);
    return {
      x: mapX + (p.x - minX) * cellPx,
      y: mapY + (p.y - minY) * cellPx,
    };
  };
  const cellCenter = (c: Cell) => {
    const tl = cellTopLeft(c);
    return { x: tl.x + cellPx / 2, y: tl.y + cellPx / 2 };
  };

  // Подложка поля карты и сплошное поле стен
  ctx.fillStyle = '#0c1727';
  ctx.fillRect(mapX - 6, mapY - 6, mapW + 12, mapH + 12);
  ctx.fillStyle = '#244061';
  ctx.fillRect(mapX, mapY, mapW, mapH);
  ctx.strokeStyle = '#5693b8';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(mapX - 1, mapY - 1, mapW + 2, mapH + 2);

  // Проходимые коридоры (светлые контрастные линии)
  const overlap = Math.min(0.8, cellPx * 0.08);
  ctx.fillStyle = '#eef6fc';
  for (let row = 0; row < maze.height; row++) {
    for (let col = 0; col < maze.width; col++) {
      if (!maze.isWalkable(col, row)) continue;
      const tl = cellTopLeft(cell(col, row));
      ctx.fillRect(tl.x - overlap / 2, tl.y - overlap / 2, cellPx + overlap, cellPx + overlap);
    }
  }

  // Выделяем стенку прямо перед крысой, на которой висит эта карта
  const hereTL = cellTopLeft(spot.cell);
  ctx.fillStyle = '#63e6ff';
  ctx.fillRect(hereTL.x, hereTL.y - Math.max(2.5, cellPx * 0.16), cellPx, Math.max(2.5, cellPx * 0.16));

  // Отметки выходов
  const exitRadius = Math.max(11, Math.min(18, cellPx * 0.62));
  for (const e of maze.exits) {
    const tl = cellTopLeft(e);
    ctx.fillStyle = '#ffe57a';
    ctx.fillRect(tl.x, tl.y, cellPx, cellPx);
    const pt = cellCenter(e);
    drawExitMarker(ctx, pt.x, pt.y, exitRadius);
  }

  // Отметка текущего положения («Вы здесь»)
  const herePt = cellCenter(spot.cell);
  const hereRadius = Math.max(10.5, Math.min(17, cellPx * 0.58));
  drawHereMarker(ctx, herePt.x, herePt.y, hereRadius);

  // Нижняя легенда
  const footerY = MAP_PX - pad - footerH;
  ctx.fillStyle = '#0e1b2e';
  ctx.fillRect(pad + 2, footerY, MAP_PX - (pad + 2) * 2, footerH - 2);
  ctx.strokeStyle = '#3d7d99';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad + 2, footerY);
  ctx.lineTo(MAP_PX - pad - 2, footerY);
  ctx.stroke();

  const legendCy = footerY + footerH / 2;
  drawHereMarker(ctx, 118, legendCy, 11);
  ctx.fillStyle = '#f0f7fc';
  ctx.font = `700 21px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ВЫ ЗДЕСЬ', 144, legendCy + 1);

  drawExitMarker(ctx, 368, legendCy, 11.5);
  ctx.fillStyle = '#ffe27a';
  ctx.fillText('ВЫХОД (СЫР)', 394, legendCy + 1);

  // Полоски малярного скотча сверху и снизу по центру (в стиле картонного стенда)
  drawTapeStrip(ctx, MAP_PX / 2, 13, 132, 22, -0.025);
  drawTapeStrip(ctx, MAP_PX / 2, MAP_PX - 11, 92, 18, 0.03);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Тонкая жёсткая подложка под настенную карту. */
function placeMapBoard(boards: MeshBuilder, c: Cell, facing: Cell): V3 {
  const toWall = dir3(facing);
  const normal = toWall.clone().negate();
  const side = rightOf(facing);
  const bw = MAP_W / 2 + BOARD_MARGIN;
  const bh = MAP_H / 2 + BOARD_MARGIN;
  const face = tileCenter3(c).addScaledVector(toWall, T / 2);
  const front = face.clone().addScaledVector(normal, 0.008 + BOARD_DEPTH).setY(MAP_HEIGHT);
  addBox(
    boards,
    front.clone().addScaledVector(normal, -BOARD_DEPTH / 2),
    side,
    normal,
    bw,
    bh,
    BOARD_DEPTH / 2,
    [0.44, 0.52, 0.62],
  );
  return front;
}

/** Детерминированный микро-наклон карты (в градусах), чтобы не выглядело стерильно. */
function mapTiltRad(c: Cell): number {
  const h = ((c.col * 73856093) ^ (c.row * 19349663)) & 0xff;
  return ((h / 255) - 0.5) * 2.0 * DEG;
}

/** Собирает 3D-меши всех настенных карт лабиринта. */
export function buildWallMaps(
  maze: Maze,
  standMaterial: THREE.Material,
  anisotropy: number,
): PropsResult {
  const spots = findWallMaps(maze);
  if (spots.length === 0) return { meshes: [], posts: [], owned: [] };

  const boards = new MeshBuilder();
  const meshes: THREE.Object3D[] = [];
  const owned: Disposable[] = [];
  const planeGeometry = new THREE.PlaneGeometry(MAP_W, MAP_H);
  owned.push(planeGeometry);

  for (const spot of spots) {
    const normal = dir3(spot.facing).negate();
    const front = placeMapBoard(boards, spot.cell, spot.facing);
    const texture = wallMapTexture(maze, spot, anisotropy);
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.78,
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.22,
    });
    const mesh = new THREE.Mesh(planeGeometry, material);
    mesh.position.copy(front).addScaledVector(normal, 0.004);
    mesh.lookAt(mesh.position.clone().add(normal));
    mesh.rotateZ(mapTiltRad(spot.cell));
    mesh.receiveShadow = true;
    meshes.push(mesh);
    owned.push(material, texture);
  }

  if (boards.count > 0) {
    const boardGeom = boards.build();
    const boardMesh = new THREE.Mesh(boardGeom, standMaterial);
    boardMesh.castShadow = true;
    boardMesh.receiveShadow = true;
    meshes.push(boardMesh);
    owned.push(boardGeom);
  }

  return { meshes, posts: [], owned };
}
