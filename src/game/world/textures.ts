// Процедурные текстуры: атлас картонных стен с космическими рисунками, верхние торцы стен,
// столешница, потолок и стены лаборатории.

import * as THREE from 'three';

import { seededRandom } from '../../core/random.ts';
import { canvasTexture, drawTape, newCanvas, polyline } from './canvas.ts';
import { WALL_PANEL_H, WALL_PANEL_W, drawSpacePanel } from './spacePanels.ts';

export interface TexturePair {
  color: THREE.Texture;
  normal: THREE.Texture;
}

export const WALL_ATLAS_COLS = 4;
export const WALL_ATLAS_ROWS = 2;
export const WALL_VARIANT_COUNT = WALL_ATLAS_COLS * WALL_ATLAS_ROWS;

/** Карта нормалей по карте высот; repeat — текстура замощается без швов. */
function normalTexture(
  width: number,
  height: number,
  heights: Float32Array,
  strength: number,
  anisotropy: number,
  repeat: boolean,
): THREE.DataTexture {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const up = (repeat ? (y + 1) % height : Math.min(height - 1, y + 1)) * width;
    const down = (repeat ? (y - 1 + height) % height : Math.max(0, y - 1)) * width;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const right = repeat ? (x + 1) % width : Math.min(width - 1, x + 1);
      const left = repeat ? (x - 1 + width) % width : Math.max(0, x - 1);
      const nx = -(heights[row + right] - heights[row + left]) * strength;
      const ny = -(heights[up + x] - heights[down + x]) * strength;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = 4 * (row + x);
      out[i] = (nx * inv * 0.5 + 0.5) * 255;
      out[i + 1] = (ny * inv * 0.5 + 0.5) * 255;
      out[i + 2] = (inv * 0.5 + 0.5) * 255;
      out[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(new Uint8Array(out.buffer), width, height, THREE.RGBAFormat);
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Прямоугольник гофрокартона: оттенок коробки, проступающая гофра, крап и сгиб. */
function drawCardboard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  horizontal: boolean,
  rand: () => number,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);

  // Полосы внутреннего гофрированного слоя.
  const step = 12;
  const limit = horizontal ? height : width;
  const band = (from: number, size: number) =>
    (horizontal ? ctx.fillRect(0, from, width, size) : ctx.fillRect(from, 0, size, height));
  for (let p = 0; p < limit; p += step) {
    ctx.fillStyle = 'rgba(72, 46, 20, 0.085)';
    band(p, step * 0.45);
    ctx.fillStyle = 'rgba(255, 240, 210, 0.055)';
    band(p + step * 0.45, step * 0.35);
  }

  // Крап переработанного картона.
  const speckles = Math.round(650 * (width * height) / (512 * 512));
  for (let i = 0; i < speckles; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const w = 1 + rand() * 7;
    const h = 1 + rand() * 3;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(68, 42, 18, 0.12)' : 'rgba(255, 245, 224, 0.10)';
    ctx.fillRect(x, y, w, h);
  }

  // Края и сгиб коробки.
  ctx.strokeStyle = 'rgba(66, 40, 16, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);
  if (rand() > 0.35) {
    const span = horizontal ? height : width;
    const crease = 70 + rand() * (span - 140);
    ctx.strokeStyle = 'rgba(78, 48, 22, 0.18)';
    ctx.lineWidth = 3;
    polyline(ctx, horizontal ? [0, crease, width, crease] : [crease, 0, crease, height]);
    ctx.stroke();
  }
}

/** Атлас 4×2 картонных стен с космическими рисунками и карта нормалей гофры. */
export function cardboardWallAtlas(anisotropy: number): TexturePair {
  const tileW = WALL_PANEL_W;
  const tileH = WALL_PANEL_H;
  const ctx = newCanvas(tileW * WALL_ATLAS_COLS, tileH * WALL_ATLAS_ROWS);
  const rand = seededRandom(7701);
  const shades = ['#c69864', '#b98856', '#cfa36e', '#a97b4c', '#c2925e', '#d3ab78', '#b48454', '#c99b68'];
  const horizontal = [false, true, true, false, false, true, false, true];   // направление гофры панели

  for (let i = 0; i < WALL_VARIANT_COUNT; i++) {
    ctx.save();
    ctx.translate((i % WALL_ATLAS_COLS) * tileW, Math.floor(i / WALL_ATLAS_COLS) * tileH);
    ctx.beginPath();
    ctx.rect(0, 0, tileW, tileH);
    ctx.clip();
    drawCardboard(ctx, tileW, tileH, shades[i], horizontal[i], rand);
    drawSpacePanel(ctx, i);
    ctx.restore();
  }

  // Высоты гофры: пропорционально стене на панель, вдавленные края.
  const ntW = 256;
  const ntH = Math.round(ntW * (tileH / tileW));
  const nw = ntW * WALL_ATLAS_COLS;
  const nh = ntH * WALL_ATLAS_ROWS;
  const heights = new Float32Array(nw * nh);
  const noise = seededRandom(8802);
  for (let i = 0; i < WALL_VARIANT_COUNT; i++) {
    const x0 = (i % WALL_ATLAS_COLS) * ntW;
    const y0 = Math.floor(i / WALL_ATLAS_COLS) * ntH;
    for (let y = 0; y < ntH; y++) {
      const edgeY = Math.min(y, ntH - 1 - y) < 4 ? -0.35 : 0;
      for (let x = 0; x < ntW; x++) {
        const edgeX = Math.min(x, ntW - 1 - x) < 4 ? -0.35 : 0;
        const flute = Math.sin(((horizontal[i] ? y : x) / 6) * Math.PI * 2) * 0.45;
        heights[(y0 + y) * nw + x0 + x] = flute + (noise() - 0.5) * 0.22 + edgeX + edgeY;
      }
    }
  }

  return {
    color: canvasTexture(ctx, anisotropy),
    normal: normalTexture(nw, nh, heights, 1.35, anisotropy, false),
  };
}

/** Верхние торцы стен: волнистый срез гофры по краям, стык створок коробки и скотч. */
export function cardboardTopTextures(anisotropy: number): TexturePair {
  const n = 512;
  const ctx = newCanvas(n);
  const rand = seededRandom(3311);
  drawCardboard(ctx, n, n, '#bc8c58', false, rand);

  const flutedEdge = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = '#8b6136';
    ctx.fillRect(x, y, w, h);
    const wave = (t: number, amplitude: number) => Math.sin((t / 12) * Math.PI * 2) * amplitude * 0.34;
    const points: number[] = [];
    if (h > w) for (let py = y; py <= y + h; py += 6) points.push(x + w / 2 + wave(py, w), py);
    else for (let px = x; px <= x + w; px += 6) points.push(px, y + h / 2 + wave(px, h));
    polyline(ctx, points);
    ctx.strokeStyle = '#523418';
    ctx.lineWidth = 3;
    ctx.stroke();
  };
  flutedEdge(0, 0, n, 24);
  flutedEdge(0, n - 24, n, 24);
  flutedEdge(0, 0, 24, n);
  flutedEdge(n - 24, 0, 24, n);

  ctx.strokeStyle = '#6c4724';
  ctx.lineWidth = 5;
  polyline(ctx, [0, n / 2, n, n / 2]);
  ctx.stroke();
  drawTape(ctx, n / 2, n / 2, n, 76, 0, 'rgba(176, 126, 68, 0.55)');

  const hn = 256;
  const heights = new Float32Array(hn * hn);
  for (let y = 0; y < hn; y++) {
    for (let x = 0; x < hn; x++) {
      const border = Math.min(x, y, hn - 1 - x, hn - 1 - y) < 12;
      const flute = border ? Math.sin(((x + y) / 5) * Math.PI * 2) * 0.7 : Math.sin((x / 7) * Math.PI * 2) * 0.25;
      const seam = Math.abs(y - hn / 2) < 4 ? -0.45 : 0;
      heights[y * hn + x] = flute + seam + (rand() - 0.5) * 0.14;
    }
  }

  return {
    color: canvasTexture(ctx, anisotropy, true),
    normal: normalTexture(hn, hn, heights, 1.5, anisotropy, true),
  };
}

/** Светлая столешница: пластик с крапом, едва заметная сетка стенда и царапины. */
export function labTableTextures(anisotropy: number): TexturePair {
  const n = 512;
  const ctx = newCanvas(n);
  const rand = seededRandom(5512);

  ctx.fillStyle = '#e7ecef';
  ctx.fillRect(0, 0, n, n);
  for (let i = 0; i < 1200; i++) {
    const x = rand() * n;
    const y = rand() * n;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(120, 140, 158, 0.09)' : 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
  }

  ctx.strokeStyle = 'rgba(116, 152, 178, 0.16)';
  ctx.lineWidth = 1;
  for (let p = 0; p < n; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, n);
    ctx.moveTo(0, p);
    ctx.lineTo(n, p);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(92, 134, 166, 0.26)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, n, n);

  ctx.strokeStyle = 'rgba(138, 152, 164, 0.18)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    const x = rand() * n;
    const y = rand() * n;
    const a = rand() * Math.PI * 2;
    const l = 12 + rand() * 36;
    polyline(ctx, [x, y, x + Math.cos(a) * l, y + Math.sin(a) * l]);
    ctx.stroke();
  }

  const hn = 256;
  const heights = new Float32Array(hn * hn);
  for (let i = 0; i < heights.length; i++) heights[i] = (rand() - 0.5) * 0.12;

  return {
    color: canvasTexture(ctx, anisotropy, true),
    normal: normalTexture(hn, hn, heights, 0.5, anisotropy, true),
  };
}

/** Потолок лаборатории: подвесные плиты 4×4 на тайл и люминесцентная панель. */
export function labCeilingTexture(anisotropy: number): THREE.CanvasTexture {
  const n = 512;
  const ctx = newCanvas(n);
  const rand = seededRandom(9012);

  ctx.fillStyle = '#dde5ec';
  ctx.fillRect(0, 0, n, n);
  ctx.fillStyle = 'rgba(130, 148, 166, 0.18)';
  for (let i = 0; i < 900; i++) ctx.fillRect(rand() * n, rand() * n, 2, 2);   // акустические точки

  ctx.strokeStyle = '#aebbc7';
  ctx.lineWidth = 4;
  for (let p = 0; p <= n; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, n);
    ctx.moveTo(0, p);
    ctx.lineTo(n, p);
    ctx.stroke();
  }

  // Светильник с решёткой-рассеивателем.
  ctx.fillStyle = '#f8feff';
  ctx.fillRect(132, 132, 248, 120);
  ctx.strokeStyle = '#9bb6c9';
  ctx.strokeRect(132, 132, 248, 120);
  ctx.strokeStyle = 'rgba(170, 210, 228, 0.45)';
  ctx.lineWidth = 2;
  for (let x = 164; x < 376; x += 32) {
    polyline(ctx, [x, 134, x, 250]);
    ctx.stroke();
  }

  return canvasTexture(ctx, anisotropy, true);
}

/** Стены лаборатории: краска и плитка, окно наблюдения, доска с графиком и шкафчик. */
export function labWallTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const ctx = newCanvas(w, h);
  const framed = (x: number, y: number, bw: number, bh: number, fill: string, stroke: string, lineWidth: number) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(x, y, bw, bh);
  };

  const paint = ctx.createLinearGradient(0, 0, 0, h);
  paint.addColorStop(0, '#cfdbe3');
  paint.addColorStop(0.58, '#dce6ec');
  paint.addColorStop(1, '#c5d4dc');
  ctx.fillStyle = paint;
  ctx.fillRect(0, 0, w, h);

  // Плитка внизу и акцентная полоса над ней.
  ctx.fillStyle = '#cad8e0';
  ctx.fillRect(0, 310, w, h - 310);
  ctx.strokeStyle = 'rgba(130, 152, 168, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 48) {
    polyline(ctx, [x, 310, x, h]);
    ctx.stroke();
  }
  for (let y = 310; y < h; y += 48) {
    polyline(ctx, [0, y, w, y]);
    ctx.stroke();
  }
  ctx.fillStyle = '#5f9ea8';
  ctx.fillRect(0, 298, w, 14);

  // Окно наблюдения с бликом.
  ctx.fillStyle = '#eef8fc';
  ctx.fillRect(68, 72, 340, 178);
  ctx.fillStyle = 'rgba(182, 224, 240, 0.45)';
  polyline(ctx, [110, 72, 190, 72, 135, 250, 70, 250], true);
  ctx.fill();
  ctx.strokeStyle = '#6f8596';
  ctx.lineWidth = 10;
  ctx.strokeRect(68, 72, 340, 178);
  ctx.lineWidth = 6;
  polyline(ctx, [238, 72, 238, 250]);
  ctx.stroke();

  // Доска с графиком опытов.
  framed(480, 92, 220, 144, '#f5f8fa', '#7b8d9c', 6);
  ctx.strokeStyle = '#3b8ea5';
  ctx.lineWidth = 4;
  polyline(ctx, [506, 206, 548, 178, 592, 188, 638, 134, 676, 120]);
  ctx.stroke();
  ctx.fillStyle = '#e07a5f';
  ctx.fillRect(506, 114, 72, 12);

  // Шкафчик с банками на полках.
  framed(764, 82, 194, 210, '#b9c9d4', '#6f8596', 6);
  ctx.fillStyle = '#d7e6ee';
  ctx.fillRect(782, 102, 158, 78);
  ctx.fillRect(782, 194, 158, 78);
  ctx.fillStyle = '#66b8c4';
  ctx.fillRect(800, 132, 28, 48);
  ctx.fillStyle = '#e5b869';
  ctx.fillRect(842, 142, 24, 38);
  ctx.fillStyle = '#7db882';
  ctx.fillRect(884, 126, 32, 54);

  return canvasTexture(ctx, anisotropy, true);
}
