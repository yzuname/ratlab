// Процедурные текстуры для лабораторного картонного лабиринта:
// - атлас 4x2 картонных стенок (гофрокартон упаковочных коробок + мультяшный космос)
// - верхний срез / склейка коробок скотчем
// - светлая лабораторная столешница с лёгкой разметкой
// - потолок лаборатории с люминесцентными панелями и стены комнаты

import * as THREE from 'three';

import { seededRandom } from '../../core/generator.ts';

export interface TexturePair {
  color: THREE.Texture;
  normal: THREE.Texture;
}

export const WALL_ATLAS_COLS = 4;
export const WALL_ATLAS_ROWS = 2;
export const WALL_VARIANT_COUNT = WALL_ATLAS_COLS * WALL_ATLAS_ROWS;

const INK = '#1d2436';
const FONT = "'Segoe UI', system-ui, Arial, sans-serif";

function canvasToTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeat = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function normalDataTexture(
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
      const dx = heights[row + right] - heights[row + left];
      const dy = heights[up + x] - heights[down + x];
      const nx = -dx * strength;
      const ny = -dy * strength;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = 4 * (row + x);
      out[i] = (nx * inv * 0.5 + 0.5) * 255;
      out[i + 1] = (ny * inv * 0.5 + 0.5) * 255;
      out[i + 2] = (inv * 0.5 + 0.5) * 255;
      out[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(new Uint8Array(out.buffer), width, height, THREE.RGBAFormat);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Прямоугольник со скруглёнными углами (совместимо со всеми браузерами). */
function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** Полупрозрачная полоска упаковочного/малярного скотча. */
function drawTape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angleRad: number,
  color = 'rgba(232, 206, 146, 0.58)',
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.fillStyle = color;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(130, 98, 52, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  // Лёгкий блик на скотче
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(-w / 2 + 4, -h / 2 + 3, w - 8, h * 0.28);
  ctx.restore();
}

/** Жёлто-чёрная предупреждающая полоса в мультяшном стиле. */
function drawHazardStripe(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#f5c73d';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = INK;
  for (let s = -h; s < w + h; s += 38) {
    ctx.beginPath();
    ctx.moveTo(x + s, y + h);
    ctx.lineTo(x + s + 18, y + h);
    ctx.lineTo(x + s + 18 + h * 0.7, y);
    ctx.lineTo(x + s + h * 0.7, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.strokeRect(x, y, w, h);
}

/** Небольшая звёздочка-искра для космических рисунков. */
function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.36;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/** Маркировка упаковочной коробки (стрелки «ВЕРХ», хрупкое, штрихкод). */
function drawBoxStamp(ctx: CanvasRenderingContext2D, kind: number, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(66, 44, 24, 0.42)';
  ctx.fillStyle = 'rgba(66, 44, 24, 0.42)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 0) {
    // «Этой стороной вверх»
    for (const ox of [-20, 20]) {
      ctx.beginPath();
      ctx.moveTo(ox, 26);
      ctx.lineTo(ox, -20);
      ctx.moveTo(ox - 11, -8);
      ctx.lineTo(ox, -22);
      ctx.lineTo(ox + 11, -8);
      ctx.stroke();
    }
    ctx.fillRect(-34, 32, 68, 5);
  } else if (kind === 1) {
    // Бокал «Осторожно, хрупкое»
    ctx.beginPath();
    ctx.moveTo(-16, -24);
    ctx.lineTo(16, -24);
    ctx.quadraticCurveTo(16, 4, 0, 8);
    ctx.quadraticCurveTo(-16, 4, -16, -24);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 28);
    ctx.moveTo(-14, 28);
    ctx.lineTo(14, 28);
    ctx.stroke();
  } else {
    // Простой штрихкод коробки
    const widths = [4, 2, 6, 3, 2, 5, 2, 4, 7, 2, 3, 5, 2, 4];
    let bx = -44;
    for (let i = 0; i < widths.length; i++) {
      if (i % 2 === 0) ctx.fillRect(bx, -18, widths[i], 36);
      bx += widths[i] + 3;
    }
  }
  ctx.restore();
}

/** Базовая фактура одного квадрата гофрокартона (разные оттенки коробок + волокна + гофра). */
function drawCardboardBase(
  ctx: CanvasRenderingContext2D,
  size: number,
  baseHex: string,
  horizontalFlutes: boolean,
  rand: () => number,
): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Полосы внутреннего гофрированного слоя, проступающие через крафт-бумагу
  const step = 12;
  for (let p = 0; p < size; p += step) {
    ctx.fillStyle = 'rgba(72, 46, 20, 0.085)';
    if (horizontalFlutes) ctx.fillRect(0, p, size, step * 0.45);
    else ctx.fillRect(p, 0, step * 0.45, size);
    ctx.fillStyle = 'rgba(255, 240, 210, 0.055)';
    if (horizontalFlutes) ctx.fillRect(0, p + step * 0.45, size, step * 0.35);
    else ctx.fillRect(p + step * 0.45, 0, step * 0.35, size);
  }

  // Пятна и крап переработанного картона
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 7;
    const h = 1 + rand() * 3;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(68, 42, 18, 0.12)' : 'rgba(255, 245, 224, 0.10)';
    ctx.fillRect(x, y, w, h);
  }

  // Сгиб коробки или склейка краёв
  ctx.strokeStyle = 'rgba(66, 40, 16, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  if (rand() > 0.35) {
    const crease = 70 + rand() * (size - 140);
    ctx.strokeStyle = 'rgba(78, 48, 22, 0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (horizontalFlutes) {
      ctx.moveTo(0, crease);
      ctx.lineTo(size, crease);
    } else {
      ctx.moveTo(crease, 0);
      ctx.lineTo(crease, size);
    }
    ctx.stroke();
  }
}

/** Рамка-обшивка с мультяшными заклёпками (общий мотив космического корабля). */
function drawHullFrame(ctx: CanvasRenderingContext2D, size: number, accent: string): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  roundRectPath(ctx, 20, 20, size - 40, size - 40, 18);
  ctx.stroke();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  roundRectPath(ctx, 30, 30, size - 60, size - 60, 12);
  ctx.stroke();

  const rivets = [
    [42, 42], [size - 42, 42], [42, size - 42], [size - 42, size - 42],
    [size / 2, 42], [size / 2, size - 42],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#d9e3ec';
    ctx.beginPath();
    ctx.arc(rx, ry, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(rx - 2, ry - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Рисуем один из 8 мультяшных космических сюжетов поверх картонной панели 512x512. */
function drawSpaceshipPanel(ctx: CanvasRenderingContext2D, variant: number, size: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (variant) {
    case 0: {
      // 0: Иллюминатор с планетой и звёздами
      drawHullFrame(ctx, size, 'rgba(72, 182, 210, 0.55)');
      const cx = size / 2;
      const cy = size * 0.46;
      const outerR = 148;
      const innerR = 114;

      // Металлический обод иллюминатора
      ctx.fillStyle = '#7d9ab0';
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8;
      ctx.stroke();

      // Заклёпки по кругу
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.fillStyle = '#dce8f2';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 131, cy + Math.sin(a) * 131, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Космос внутри иллюминатора
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.clip();
      const g = ctx.createLinearGradient(cx - innerR, cy - innerR, cx + innerR, cy + innerR);
      g.addColorStop(0, '#131d3d');
      g.addColorStop(1, '#2d2459');
      ctx.fillStyle = g;
      ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

      // Звёзды
      const stars: [number, number, number][] = [
        [-65, -52, 9], [58, -60, 7], [-48, 56, 6], [68, 42, 10], [10, -78, 5], [-82, 10, 5],
      ];
      for (const [sx, sy, sr] of stars) drawStar(ctx, cx + sx, cy + sy, sr, '#fff4b8');

      // Кольца планеты (задняя часть)
      ctx.strokeStyle = '#ffcf5c';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.ellipse(cx + 8, cy + 8, 84, 24, -0.35, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Мультяшная планета
      ctx.fillStyle = '#ff7b54';
      ctx.beginPath();
      ctx.arc(cx + 8, cy + 8, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffa65c';
      ctx.beginPath();
      ctx.arc(cx - 6, cy - 8, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx + 8, cy + 8, 46, 0, Math.PI * 2);
      ctx.stroke();

      // Кольца планеты (передняя часть)
      ctx.strokeStyle = '#ffe17d';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.ellipse(cx + 8, cy + 8, 84, 24, -0.35, 0, Math.PI);
      ctx.stroke();

      // Мультяшный блик на стекле
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR - 18, -2.55, -1.8);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.stroke();

      drawTape(ctx, 92, 62, 120, 34, -0.38);
      drawBoxStamp(ctx, 0, size - 78, size - 72);
      break;
    }

    case 1: {
      // 1: Пульт управления с радаром и кнопками
      drawHullFrame(ctx, size, 'rgba(245, 199, 61, 0.55)');
      // Корпус консоли
      ctx.fillStyle = '#6f879c';
      roundRectPath(ctx, 56, 62, size - 112, 340, 22);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Экран радара
      ctx.fillStyle = '#153b37';
      roundRectPath(ctx, 84, 88, 200, 165, 14);
      ctx.fill();
      ctx.stroke();

      const rx = 184;
      const ry = 170;
      ctx.strokeStyle = '#4ef2b8';
      ctx.lineWidth = 3;
      for (const r of [26, 52, 74]) {
        ctx.beginPath();
        ctx.arc(rx, ry, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(rx - 76, ry);
      ctx.lineTo(rx + 76, ry);
      ctx.moveTo(rx, ry - 76);
      ctx.lineTo(rx, ry + 76);
      ctx.stroke();
      ctx.fillStyle = 'rgba(78, 242, 184, 0.28)';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.arc(rx, ry, 74, -0.9, -0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff16b';
      ctx.beginPath();
      ctx.arc(rx + 36, ry - 28, 7, 0, Math.PI * 2);
      ctx.fill();

      // Осциллограф справа
      ctx.fillStyle = '#1a2d47';
      roundRectPath(ctx, 304, 88, 126, 165, 14);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#63e6ff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(318, 170);
      ctx.lineTo(340, 130);
      ctx.lineTo(362, 206);
      ctx.lineTo(384, 142);
      ctx.lineTo(404, 192);
      ctx.lineTo(418, 170);
      ctx.stroke();

      // Разноцветные кнопки и тумблеры
      const btns: [number, number, string][] = [
        [114, 316, '#ff595e'], [182, 316, '#ffca3a'], [250, 316, '#52d681'], [318, 316, '#4cc9f0'],
      ];
      for (const [bx, by, col] of btns) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(bx, by, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(bx - 7, by - 7, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      // Рычаг
      ctx.fillStyle = '#3a4a5c';
      roundRectPath(ctx, 376, 276, 36, 94, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff595e';
      roundRectPath(ctx, 368, 294, 52, 28, 10);
      ctx.fill();
      ctx.stroke();

      drawBoxStamp(ctx, 2, 118, size - 48);
      drawTape(ctx, size - 90, 56, 110, 32, 0.34);
      break;
    }

    case 2: {
      // 2: Обшивка корпуса + полоса опасности + маркировка коробки
      drawHullFrame(ctx, size, 'rgba(99, 206, 232, 0.48)');
      // Накладные мультяшные пластины обшивки
      ctx.fillStyle = 'rgba(136, 166, 186, 0.65)';
      roundRectPath(ctx, 52, 58, 192, 168, 14);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.fillStyle = 'rgba(118, 148, 172, 0.62)';
      roundRectPath(ctx, 266, 58, 194, 168, 14);
      ctx.fill();
      ctx.stroke();

      // Трафаретная надпись «КОСМО-01»
      ctx.fillStyle = INK;
      ctx.font = `800 32px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('КОСМО-01', 148, 142);

      // Значок планеты на второй пластине
      ctx.fillStyle = '#4cc9f0';
      ctx.beginPath();
      ctx.arc(363, 142, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffca3a';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(363, 142, 58, 16, -0.3, 0, Math.PI * 2);
      ctx.stroke();

      // Знаки упаковочной коробки видны прямо на свободном картоне!
      drawBoxStamp(ctx, 0, 128, 300);
      drawBoxStamp(ctx, 1, 240, 300);
      drawBoxStamp(ctx, 2, 368, 304);

      drawHazardStripe(ctx, 44, size - 118, size - 88, 54);
      drawTape(ctx, size / 2, 46, 150, 32, 0.04);
      break;
    }

    case 3: {
      // 3: Космические трубы, манометр и красный вентиль
      drawHullFrame(ctx, size, 'rgba(255, 148, 72, 0.5)');
      // Горизонтальные мультяшные трубы
      const drawPipe = (y: number, h: number, main: string, hi: string) => {
        ctx.fillStyle = main;
        ctx.fillRect(28, y, size - 56, h);
        ctx.fillStyle = hi;
        ctx.fillRect(28, y + 6, size - 56, h * 0.28);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.strokeRect(28, y, size - 56, h);
        // Фланцы
        for (const fx of [130, 360]) {
          ctx.fillStyle = '#8fa4b8';
          roundRectPath(ctx, fx, y - 10, 26, h + 20, 6);
          ctx.fill();
          ctx.stroke();
        }
      };
      drawPipe(104, 48, '#46b5d1', '#9be7f5');
      drawPipe(318, 54, '#f28f3b', '#ffd099');

      // Вертикальная перемычка
      ctx.fillStyle = '#46b5d1';
      ctx.fillRect(232, 152, 46, 166);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.strokeRect(232, 152, 46, 166);

      // Красный вентиль в центре
      const vx = 255;
      const vy = 236;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(vx, vy, 54, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ff4d5a';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(vx, vy, 54, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.35;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.lineTo(vx + Math.cos(a) * 52, vy + Math.sin(a) * 52);
        ctx.stroke();
        ctx.strokeStyle = '#ff4d5a';
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      ctx.fillStyle = '#ffca3a';
      ctx.beginPath();
      ctx.arc(vx, vy, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.stroke();

      // Манометр слева
      ctx.fillStyle = '#f8f9fa';
      ctx.beginPath();
      ctx.arc(110, 236, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#ff595e';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(110, 236, 30, -0.9, 0.25);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(110, 236);
      ctx.lineTo(132, 214);
      ctx.stroke();

      drawTape(ctx, size - 78, size - 56, 120, 32, -0.28);
      break;
    }

    case 4: {
      // 4: Герметичный люк отсека + решётка вентиляции
      drawHullFrame(ctx, size, 'rgba(255, 202, 58, 0.55)');
      // Контур люка
      ctx.fillStyle = '#7c96aa';
      roundRectPath(ctx, 84, 58, size - 168, 290, 48);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8;
      ctx.stroke();

      // Внутренняя дверь
      ctx.fillStyle = '#9bb4c7';
      roundRectPath(ctx, 114, 88, size - 228, 230, 34);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.stroke();

      // Окошко люка
      ctx.fillStyle = '#203657';
      roundRectPath(ctx, 176, 114, 160, 62, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(130, 224, 255, 0.45)';
      ctx.fillRect(194, 126, 48, 12);

      // Надпись и рукоять
      ctx.fillStyle = INK;
      ctx.font = `800 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ОТСЕК-04', size / 2, 224);

      ctx.fillStyle = '#ffca3a';
      roundRectPath(ctx, 206, 258, 100, 28, 12);
      ctx.fill();
      ctx.stroke();

      // Решётка вентиляции внизу
      ctx.fillStyle = '#4c6073';
      roundRectPath(ctx, 96, 374, size - 192, 82, 12);
      ctx.fill();
      ctx.stroke();
      for (let vy = 392; vy <= 438; vy += 15) {
        ctx.fillStyle = '#1f2b3a';
        ctx.fillRect(118, vy, size - 236, 8);
      }

      drawTape(ctx, 82, 370, 96, 30, 0.45);
      break;
    }

    case 5: {
      // 5: Звёздная карта с маршрутом к «Сырной Луне»
      drawHullFrame(ctx, size, 'rgba(76, 201, 240, 0.55)');
      ctx.fillStyle = '#5f768c';
      roundRectPath(ctx, 54, 66, size - 108, 316, 22);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Тёмно-синий экран карты
      ctx.fillStyle = '#142442';
      roundRectPath(ctx, 76, 90, size - 152, 268, 14);
      ctx.fill();
      ctx.stroke();

      // Сетка на экране
      ctx.strokeStyle = 'rgba(76, 201, 240, 0.22)';
      ctx.lineWidth = 2;
      for (let gx = 120; gx < size - 80; gx += 46) {
        ctx.beginPath();
        ctx.moveTo(gx, 92);
        ctx.lineTo(gx, 356);
        ctx.stroke();
      }
      for (let gy = 136; gy < 356; gy += 46) {
        ctx.beginPath();
        ctx.moveTo(78, gy);
        ctx.lineTo(size - 78, gy);
        ctx.stroke();
      }

      // Пунктирная траектория полёта
      ctx.save();
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = '#63f5b8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(138, 294);
      ctx.quadraticCurveTo(234, 150, 368, 162);
      ctx.stroke();
      ctx.restore();

      // Голубая планета-старт
      ctx.fillStyle = '#4cc9f0';
      ctx.beginPath();
      ctx.arc(138, 294, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.stroke();

      // Жёлтая «сырная» луна-цель с кратерами!
      ctx.fillStyle = '#ffd94a';
      ctx.beginPath();
      ctx.arc(368, 162, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0aa24';
      for (const [cx, cy, cr] of [[355, 150, 9], [382, 174, 7], [362, 180, 5]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
      }

      drawStar(ctx, 210, 146, 8, '#ffffff');
      drawStar(ctx, 296, 282, 10, '#fff3b0');
      drawStar(ctx, 134, 158, 6, '#90e0ef');

      // Подпись снизу на картоне
      ctx.fillStyle = INK;
      ctx.font = `700 28px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('КУРС: СЫР-9', size / 2, 434);
      drawTape(ctx, size - 102, 74, 114, 30, 0.25);
      break;
    }

    case 6: {
      // 6: Энергоячейки / батареи корабля
      drawHullFrame(ctx, size, 'rgba(82, 214, 129, 0.55)');
      // Ниша
      ctx.fillStyle = '#495c6e';
      roundRectPath(ctx, 64, 72, size - 128, 280, 18);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Три светящиеся энергоколбы
      for (let i = 0; i < 3; i++) {
        const bx = 104 + i * 112;
        ctx.fillStyle = '#183338';
        roundRectPath(ctx, bx, 104, 78, 216, 20);
        ctx.fill();
        ctx.stroke();

        const level = i === 1 ? 0.85 : i === 0 ? 0.72 : 0.94;
        const fillH = Math.round(188 * level);
        ctx.fillStyle = i === 1 ? '#4cc9f0' : '#57f287';
        roundRectPath(ctx, bx + 10, 306 - fillH, 58, fillH, 12);
        ctx.fill();

        // Блик и деления
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(bx + 18, 124, 10, 156);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        for (let y = 148; y <= 270; y += 34) {
          ctx.beginPath();
          ctx.moveTo(bx + 12, y);
          ctx.lineTo(bx + 66, y);
          ctx.stroke();
        }
      }

      // Жёлтый треугольник «ЭНЕРГИЯ»
      ctx.fillStyle = '#ffca3a';
      ctx.beginPath();
      ctx.moveTo(118, 374);
      ctx.lineTo(164, 452);
      ctx.lineTo(72, 452);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(123, 396);
      ctx.lineTo(106, 424);
      ctx.lineTo(118, 424);
      ctx.lineTo(112, 444);
      ctx.lineTo(132, 416);
      ctx.lineTo(119, 416);
      ctx.closePath();
      ctx.fill();

      drawBoxStamp(ctx, 1, 354, 418);
      drawTape(ctx, 90, 74, 106, 30, -0.35);
      break;
    }

    default: {
      // 7: Мультяшная ракета на взлёте!
      drawHullFrame(ctx, size, 'rgba(255, 110, 84, 0.55)');
      // Космический «наклеенный» плакат
      ctx.fillStyle = '#203159';
      roundRectPath(ctx, 74, 64, size - 148, size - 134, 24);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.stroke();

      drawStar(ctx, 134, 128, 10, '#fff3b0');
      drawStar(ctx, 376, 136, 12, '#63e6ff');
      drawStar(ctx, 146, 342, 8, '#ffffff');
      drawStar(ctx, 368, 318, 9, '#ffca3a');

      ctx.save();
      ctx.translate(size / 2, size / 2 + 8);
      ctx.rotate(-0.28);

      // Пламя двигателя
      ctx.fillStyle = '#ff7b29';
      ctx.beginPath();
      ctx.moveTo(-26, 76);
      ctx.lineTo(0, 142);
      ctx.lineTo(26, 76);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe156';
      ctx.beginPath();
      ctx.moveTo(-14, 76);
      ctx.lineTo(0, 116);
      ctx.lineTo(14, 76);
      ctx.closePath();
      ctx.fill();

      // Стабилизаторы
      ctx.fillStyle = '#ff595e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 34, 20);
        ctx.lineTo(s * 74, 72);
        ctx.lineTo(s * 34, 72);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Корпус ракеты
      ctx.fillStyle = '#f5f7fa';
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.quadraticCurveTo(56, -42, 40, 74);
      ctx.lineTo(-40, 74);
      ctx.quadraticCurveTo(-56, -42, 0, -118);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Красный нос ракеты
      ctx.fillStyle = '#ff595e';
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.quadraticCurveTo(28, -82, 34, -52);
      ctx.lineTo(-34, -52);
      ctx.quadraticCurveTo(-28, -82, 0, -118);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Круглый иллюминатор ракеты
      ctx.fillStyle = '#4cc9f0';
      ctx.beginPath();
      ctx.arc(0, -4, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-8, -10, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Плакат приклеен скотчем по углам к картону!
      drawTape(ctx, 100, 76, 94, 28, -0.58);
      drawTape(ctx, size - 100, size - 82, 94, 28, -0.58);
      break;
    }
  }
}

/** Атлас 4x2 (2048x1024) картонных стенок с мультяшной космической стилизацией + карта нормалей гофры. */
export function cardboardWallAtlas(anisotropy: number): TexturePair {
  const tile = 512;
  const w = tile * WALL_ATLAS_COLS;
  const h = tile * WALL_ATLAS_ROWS;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRandom(7701);

  // Разные оттенки упаковочного картона для разных коробок
  const shades = [
    '#c69864', '#b98856', '#cfa36e', '#a97b4c',
    '#c2925e', '#d3ab78', '#b48454', '#c99b68',
  ];
  const horizontal = [false, true, true, false, false, true, false, true];

  for (let i = 0; i < WALL_VARIANT_COUNT; i++) {
    const col = i % WALL_ATLAS_COLS;
    const row = Math.floor(i / WALL_ATLAS_COLS);
    ctx.save();
    ctx.translate(col * tile, row * tile);
    ctx.beginPath();
    ctx.rect(0, 0, tile, tile);
    ctx.clip();
    drawCardboardBase(ctx, tile, shades[i], horizontal[i], rand);
    drawSpaceshipPanel(ctx, i, tile);
    ctx.restore();
  }

  // Карта нормалей гофрокартона (1024x512, 256x256 на панель — быстро и чётко)
  const nt = 256;
  const nw = nt * WALL_ATLAS_COLS;
  const nh = nt * WALL_ATLAS_ROWS;
  const heights = new Float32Array(nw * nh);
  const nRand = seededRandom(8802);
  for (let i = 0; i < WALL_VARIANT_COUNT; i++) {
    const col = i % WALL_ATLAS_COLS;
    const row = Math.floor(i / WALL_ATLAS_COLS);
    const horiz = horizontal[i];
    for (let y = 0; y < nt; y++) {
      const gy = row * nt + y;
      const edgeY = Math.min(y, nt - 1 - y) < 4 ? -0.35 : 0;
      for (let x = 0; x < nt; x++) {
        const gx = col * nt + x;
        const edgeX = Math.min(x, nt - 1 - x) < 4 ? -0.35 : 0;
        const fluteCoord = horiz ? y : x;
        const flute = Math.sin((fluteCoord / 6) * Math.PI * 2) * 0.45;
        const fiber = (nRand() - 0.5) * 0.22;
        heights[gy * nw + gx] = flute + fiber + edgeX + edgeY;
      }
    }
  }

  return {
    color: canvasToTexture(canvas, anisotropy, false),
    normal: normalDataTexture(nw, nh, heights, 1.35, anisotropy, false),
  };
}

/** Верхние торцы картонных стен: слоистые гофро-края, створки коробок и коричневый скотч. */
export function cardboardTopTextures(anisotropy: number): TexturePair {
  const n = 512;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRandom(3311);

  drawCardboardBase(ctx, n, '#bc8c58', false, rand);

  // Волнистый торец гофрокартона вдоль краёв квадрата
  const drawFlutedEdge = (x: number, y: number, w: number, h: number, vertical: boolean) => {
    ctx.fillStyle = '#8b6136';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#523418';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (vertical) {
      for (let py = y; py <= y + h; py += 6) {
        const px = x + w * 0.5 + Math.sin((py / 12) * Math.PI * 2) * (w * 0.34);
        if (py === y) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    } else {
      for (let px = x; px <= x + w; px += 6) {
        const py = y + h * 0.5 + Math.sin((px / 12) * Math.PI * 2) * (h * 0.34);
        if (px === x) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  };
  drawFlutedEdge(0, 0, n, 24, false);
  drawFlutedEdge(0, n - 24, n, 24, false);
  drawFlutedEdge(0, 0, 24, n, true);
  drawFlutedEdge(n - 24, 0, 24, n, true);

  // Стык створок коробки и полоса упаковочного скотча
  ctx.strokeStyle = '#6c4724';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, n / 2);
  ctx.lineTo(n, n / 2);
  ctx.stroke();
  drawTape(ctx, n / 2, n / 2, n, 76, 0, 'rgba(176, 126, 68, 0.55)');

  const hSize = 256;
  const heights = new Float32Array(hSize * hSize);
  for (let y = 0; y < hSize; y++) {
    for (let x = 0; x < hSize; x++) {
      const border = Math.min(x, y, hSize - 1 - x, hSize - 1 - y) < 12;
      const flute = border ? Math.sin(((x + y) / 5) * Math.PI * 2) * 0.7 : Math.sin((x / 7) * Math.PI * 2) * 0.25;
      const seam = Math.abs(y - hSize / 2) < 4 ? -0.45 : 0;
      heights[y * hSize + x] = flute + seam + (rand() - 0.5) * 0.14;
    }
  }

  return {
    color: canvasToTexture(canvas, anisotropy, true),
    normal: normalDataTexture(hSize, hSize, heights, 1.5, anisotropy, true),
  };
}

/** Светлая лабораторная столешница (ламинат с едва заметной миллиметровой разметкой и потёртостями). */
export function labTableTextures(anisotropy: number): TexturePair {
  const n = 512;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRandom(5512);

  ctx.fillStyle = '#e7ecef';
  ctx.fillRect(0, 0, n, n);

  // Лёгкий микро-крап лабораторного пластика
  for (let i = 0; i < 1200; i++) {
    const x = rand() * n;
    const y = rand() * n;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(120, 140, 158, 0.09)' : 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
  }

  // Нежная разметка испытательного стенда (сетка)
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

  // Едва заметные царапины от лапок и картона
  ctx.strokeStyle = 'rgba(138, 152, 164, 0.18)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    const x = rand() * n;
    const y = rand() * n;
    const a = rand() * Math.PI * 2;
    const l = 12 + rand() * 36;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }

  const hSize = 256;
  const heights = new Float32Array(hSize * hSize);
  for (let i = 0; i < heights.length; i++) heights[i] = (rand() - 0.5) * 0.12;

  return {
    color: canvasToTexture(canvas, anisotropy, true),
    normal: normalDataTexture(hSize, hSize, heights, 0.5, anisotropy, true),
  };
}

/** Потолок лаборатории: подвесная сетка плит и яркие люминесцентные светильники. */
export function labCeilingTexture(anisotropy: number): THREE.CanvasTexture {
  const n = 512;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRandom(9012);

  ctx.fillStyle = '#dde5ec';
  ctx.fillRect(0, 0, n, n);

  // Акустические точки на потолочных плитах
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = 'rgba(130, 148, 166, 0.18)';
    ctx.fillRect(rand() * n, rand() * n, 2, 2);
  }

  // Каркас подвесного потолка (4x4 плиты на тайл)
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

  // Яркая люминесцентная панель (2x1 плиты)
  ctx.fillStyle = '#f8feff';
  ctx.fillRect(132, 132, 248, 120);
  ctx.strokeStyle = '#9bb6c9';
  ctx.lineWidth = 4;
  ctx.strokeRect(132, 132, 248, 120);
  // Решётка-рассеиватель светильника
  ctx.strokeStyle = 'rgba(170, 210, 228, 0.45)';
  ctx.lineWidth = 2;
  for (let x = 164; x < 376; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 134);
    ctx.lineTo(x, 250);
    ctx.stroke();
  }

  return canvasToTexture(canvas, anisotropy, true);
}

/** Стены большой лаборатории вокруг стола: плитка, приборы, окна наблюдения и графики. */
export function labWallTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Верхняя часть — светлая серо-мятная краска лаборатории
  const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
  wallGrad.addColorStop(0, '#cfdbe3');
  wallGrad.addColorStop(0.58, '#dce6ec');
  wallGrad.addColorStop(1, '#c5d4dc');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Нижняя облицовка лабораторной плиткой
  ctx.fillStyle = '#cad8e0';
  ctx.fillRect(0, 310, w, h - 310);
  ctx.strokeStyle = 'rgba(130, 152, 168, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 310);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 310; y < h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Горизонтальная акцентная лабораторная полоса
  ctx.fillStyle = '#5f9ea8';
  ctx.fillRect(0, 298, w, 14);

  // Большое окно наблюдения с матовым светом
  ctx.fillStyle = '#eef8fc';
  ctx.fillRect(68, 72, 340, 178);
  ctx.fillStyle = 'rgba(182, 224, 240, 0.45)';
  ctx.beginPath();
  ctx.moveTo(110, 72);
  ctx.lineTo(190, 72);
  ctx.lineTo(135, 250);
  ctx.lineTo(70, 250);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6f8596';
  ctx.lineWidth = 10;
  ctx.strokeRect(68, 72, 340, 178);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(238, 72);
  ctx.lineTo(238, 250);
  ctx.stroke();

  // Настенная доска с графиками опытов
  ctx.fillStyle = '#f5f8fa';
  ctx.fillRect(480, 92, 220, 144);
  ctx.strokeStyle = '#7b8d9c';
  ctx.lineWidth = 6;
  ctx.strokeRect(480, 92, 220, 144);
  ctx.strokeStyle = '#3b8ea5';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(506, 206);
  ctx.lineTo(548, 178);
  ctx.lineTo(592, 188);
  ctx.lineTo(638, 134);
  ctx.lineTo(676, 120);
  ctx.stroke();
  ctx.fillStyle = '#e07a5f';
  ctx.fillRect(506, 114, 72, 12);

  // Лабораторный шкафчик с колбами-силуэтами
  ctx.fillStyle = '#b9c9d4';
  ctx.fillRect(764, 82, 194, 210);
  ctx.strokeStyle = '#6f8596';
  ctx.lineWidth = 6;
  ctx.strokeRect(764, 82, 194, 210);
  ctx.fillStyle = '#d7e6ee';
  ctx.fillRect(782, 102, 158, 78);
  ctx.fillRect(782, 194, 158, 78);
  // Силуэты банок на полках
  ctx.fillStyle = '#66b8c4';
  ctx.fillRect(800, 132, 28, 48);
  ctx.fillStyle = '#e5b869';
  ctx.fillRect(842, 142, 24, 38);
  ctx.fillStyle = '#7db882';
  ctx.fillRect(884, 126, 32, 54);

  return canvasToTexture(canvas, anisotropy, true);
}
