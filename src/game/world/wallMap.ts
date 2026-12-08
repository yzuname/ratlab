// Настенные карты отсека: чертёж всего лабиринта (верх карты — стена перед крысой),
// отметка «Вы здесь», выход и компас на север.

import * as THREE from 'three';

import { toScreen } from '../../core/hints.ts';
import { NORTH, cell, type Cell, type Maze } from '../../core/maze.ts';
import type { WallMapSpot } from '../../core/wallMaps.ts';
import { DEG } from '../config.ts';
import { FONT, canvasTexture, circle, drawTape, newCanvas, polyline } from './canvas.ts';
import { dir3 } from './coords.ts';
import { MeshBuilder } from './meshBuilder.ts';
import { addWallBoard, posterMesh, type Poster } from './props.ts';
import { litMaterial, mesh } from './scene.ts';

const PX = 640;
const MAP: Poster = { w: 1.20, h: 1.20, y: 1.12, margin: 0.032, depth: 0.018, rgb: [0.44, 0.52, 0.62] };
const TAPE = 'rgba(235, 206, 134, 0.78)';

/** Мягкое свечение вокруг значка. */
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, rgb: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  circle(ctx, x, y, r1);
  ctx.fill();
}

/** «Вы здесь»: красный маячок с белой стрелкой вверх — в стену с этой картой. */
function drawHereMarker(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  glow(ctx, x, y, r * 0.4, r * 2.2, '255, 76, 76', 0.55);
  ctx.strokeStyle = 'rgba(255, 132, 132, 0.9)';
  ctx.lineWidth = 2;
  circle(ctx, x, y, r * 1.42);
  ctx.stroke();

  ctx.fillStyle = '#ff4444';
  circle(ctx, x, y, r);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.stroke();

  const t = r * 0.56;
  ctx.fillStyle = '#ffffff';
  polyline(ctx, [x, y - t * 1.05, x + t * 0.85, y + t * 0.72, x, y + t * 0.32, x - t * 0.85, y + t * 0.72], true);
  ctx.fill();
}

/** Выход: золотой маячок с ломтиком сыра. */
function drawExitMarker(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  glow(ctx, x, y, r * 0.4, r * 2.3, '255, 212, 64', 0.62);
  ctx.fillStyle = '#ffd23f';
  circle(ctx, x, y, r);
  ctx.fill();
  ctx.strokeStyle = '#14253d';
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.stroke();

  const c = r * 0.62;
  ctx.fillStyle = '#14253d';
  polyline(ctx, [x - c * 0.8, y + c * 0.55, x + c * 0.9, y + c * 0.05, x - c * 0.55, y - c * 0.7], true);
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  circle(ctx, x - c * 0.22, y + c * 0.08, Math.max(1.3, c * 0.19));
  ctx.fill();
}

/** Компас в шапке: красная стрелка показывает север на повёрнутой карте. */
function drawCompass(ctx: CanvasRenderingContext2D, cx: number, cy: number, facing: Cell): void {
  const n = toScreen(facing, NORTH);
  ctx.save();
  ctx.translate(cx, cy);

  ctx.strokeStyle = 'rgba(155, 231, 245, 0.55)';
  ctx.lineWidth = 2;
  circle(ctx, 0, 0, 17);
  ctx.stroke();

  ctx.save();
  ctx.rotate(Math.atan2(n.y, n.x));
  ctx.fillStyle = '#ff6b6b';
  polyline(ctx, [13, 0, 2, -4.5, 2, 4.5], true);
  ctx.fill();
  ctx.fillStyle = '#9be7f5';
  polyline(ctx, [-11, 0, 2, -3.5, 2, 3.5], true);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#9be7f5';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('С', -23, 1);
  ctx.restore();
}

/** Текстура карты, повёрнутой так, чтобы её верх совпадал с направлением spot.facing. */
function wallMapTexture(maze: Maze, spot: WallMapSpot, anisotropy: number, sizePx = PX): THREE.CanvasTexture {
  const px = Math.max(128, Math.round(sizePx));
  const ctx = newCanvas(px);
  if (px !== PX) ctx.scale(px / PX, px / PX);
  const pad = 14;
  const headerH = 52;
  const footerH = 60;

  // Тёмно-синий чертёж с мелкой сеткой и рамкой.
  ctx.fillStyle = '#14253d';
  ctx.fillRect(0, 0, PX, PX);
  ctx.strokeStyle = 'rgba(110, 210, 245, 0.09)';
  ctx.lineWidth = 1;
  for (let i = 24; i < PX; i += 24) {
    polyline(ctx, [i, 0, i, PX]);
    ctx.stroke();
    polyline(ctx, [0, i, PX, i]);
    ctx.stroke();
  }
  ctx.strokeStyle = '#4da6c9';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, pad, PX - pad * 2, PX - pad * 2);

  /** Тёмная полоса шапки или легенды с разделительной линией на высоте lineY. */
  const band = (y: number, h: number, lineY: number) => {
    ctx.fillStyle = '#0e1b2e';
    ctx.fillRect(pad + 2, y, PX - (pad + 2) * 2, h);
    ctx.strokeStyle = '#3d7d99';
    ctx.lineWidth = 2;
    polyline(ctx, [pad + 2, lineY, PX - pad - 2, lineY]);
    ctx.stroke();
  };

  band(pad + 2, headerH, pad + 2 + headerH);
  ctx.fillStyle = '#9be7f5';
  ctx.font = `800 24px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('КАРТА ОТСЕКА', pad + 22, pad + 2 + headerH / 2 + 1);
  drawCompass(ctx, PX - pad - 30, pad + 2 + headerH / 2, spot.facing);

  // Область схемы между шапкой и легендой.
  const viewX = 28;
  const viewY = pad + headerH + 14;
  const viewW = PX - viewX * 2;
  const viewH = PX - pad - footerH - 12 - viewY;

  // Габариты повёрнутой сетки лабиринта.
  const corners = [cell(0, 0), cell(maze.width - 1, 0), cell(0, maze.height - 1), cell(maze.width - 1, maze.height - 1)]
    .map((c) => toScreen(spot.facing, c));
  const minX = Math.min(...corners.map((p) => p.x));
  const maxX = Math.max(...corners.map((p) => p.x));
  const minY = Math.min(...corners.map((p) => p.y));
  const maxY = Math.max(...corners.map((p) => p.y));
  const gridW = maxX - minX + 1;
  const gridH = maxY - minY + 1;

  const innerPad = 24;
  const size = Math.min((viewW - innerPad * 2) / gridW, (viewH - innerPad * 2) / gridH);
  const mapW = gridW * size;
  const mapH = gridH * size;
  const mapX = viewX + (viewW - mapW) / 2;
  const mapY = viewY + (viewH - mapH) / 2;

  const topLeft = (c: Cell) => {
    const p = toScreen(spot.facing, c);
    return { x: mapX + (p.x - minX) * size, y: mapY + (p.y - minY) * size };
  };
  const center = (c: Cell) => {
    const tl = topLeft(c);
    return { x: tl.x + size / 2, y: tl.y + size / 2 };
  };

  // Подложка и сплошное поле стен.
  ctx.fillStyle = '#0c1727';
  ctx.fillRect(mapX - 6, mapY - 6, mapW + 12, mapH + 12);
  ctx.fillStyle = '#244061';
  ctx.fillRect(mapX, mapY, mapW, mapH);
  ctx.strokeStyle = '#5693b8';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(mapX - 1, mapY - 1, mapW + 2, mapH + 2);

  // Проходимые коридоры — светлые, с лёгким нахлёстом, чтобы не было щелей.
  const overlap = Math.min(0.8, size * 0.08);
  ctx.fillStyle = '#eef6fc';
  for (let row = 0; row < maze.height; row++) {
    for (let col = 0; col < maze.width; col++) {
      if (!maze.isWalkable(col, row)) continue;
      const tl = topLeft(cell(col, row));
      ctx.fillRect(tl.x - overlap / 2, tl.y - overlap / 2, size + overlap, size + overlap);
    }
  }

  // Стена перед крысой, на которой висит эта карта.
  const here = topLeft(spot.cell);
  const edge = Math.max(2.5, size * 0.16);
  ctx.fillStyle = '#63e6ff';
  ctx.fillRect(here.x, here.y - edge, size, edge);

  for (const e of maze.exits) {
    const tl = topLeft(e);
    ctx.fillStyle = '#ffe57a';
    ctx.fillRect(tl.x, tl.y, size, size);
    drawExitMarker(ctx, center(e).x, center(e).y, Math.max(11, Math.min(18, size * 0.62)));
  }
  drawHereMarker(ctx, center(spot.cell).x, center(spot.cell).y, Math.max(10.5, Math.min(17, size * 0.58)));

  // Легенда.
  const footerY = PX - pad - footerH;
  const legendY = footerY + footerH / 2;
  band(footerY, footerH - 2, footerY);
  drawHereMarker(ctx, 118, legendY, 11);
  ctx.fillStyle = '#f0f7fc';
  ctx.font = `700 21px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ВЫ ЗДЕСЬ', 144, legendY + 1);
  drawExitMarker(ctx, 368, legendY, 11.5);
  ctx.fillStyle = '#ffe27a';
  ctx.fillText('ВЫХОД (СЫР)', 394, legendY + 1);

  drawTape(ctx, PX / 2, 13, 132, 22, -0.025, TAPE);
  drawTape(ctx, PX / 2, PX - 11, 92, 18, 0.03, TAPE);
  return canvasTexture(ctx, anisotropy);
}

/** Детерминированный лёгкий наклон карты, чтобы не выглядело стерильно. */
function mapTilt(c: Cell): number {
  const h = ((c.col * 73856093) ^ (c.row * 19349663)) & 0xff;
  return ((h / 255) - 0.5) * 2.0 * DEG;
}

export function buildWallMaps(
  maze: Maze,
  spots: readonly WallMapSpot[],
  boardMaterial: THREE.Material,
  anisotropy: number,
  sizePx = PX,
): THREE.Group {
  const group = new THREE.Group();
  const boards = new MeshBuilder();
  const sheet = new THREE.PlaneGeometry(MAP.w, MAP.h);
  for (const spot of spots) {
    const front = addWallBoard(boards, MAP, spot.cell, spot.facing);
    const material = litMaterial(wallMapTexture(maze, spot, anisotropy, sizePx), 0.22, 0.78);
    group.add(posterMesh(sheet, material, front, dir3(spot.facing).negate(), mapTilt(spot.cell)));
  }
  if (boards.count > 0) group.add(mesh(boards.build(), boardMaterial, 'both'));
  return group;
}
