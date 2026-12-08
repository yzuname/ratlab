// Мультяшные рисунки «под космический корабль» поверх картонных стен: 8 панелей с пропорциями стены (TILE × WALL_HEIGHT).

import { TILE, WALL_HEIGHT } from '../config.ts';
import { FONT, circle, drawHazard, drawTape, polyline, roundRect } from './canvas.ts';

export const WALL_PANEL_W = 512;
export const WALL_PANEL_H = Math.round(WALL_PANEL_W * (WALL_HEIGHT / TILE));

const W = WALL_PANEL_W;
const H = WALL_PANEL_H;
const INK = '#1d2436';

type Ctx = CanvasRenderingContext2D;

// Заливка и обводка текущего контура.
function fill(ctx: Ctx, color: string): void {
  ctx.fillStyle = color;
  ctx.fill();
}

function stroke(ctx: Ctx, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Залить текущий контур цветом и обвести тушью. */
function inked(ctx: Ctx, color: string, width: number): void {
  fill(ctx, color);
  stroke(ctx, INK, width);
}

function label(ctx: Ctx, text: string, x: number, y: number, font: string, baseline: CanvasTextBaseline = 'middle'): void {
  ctx.fillStyle = INK;
  ctx.font = `${font} ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = baseline;
  ctx.fillText(text, x, y);
}

function star(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  const points: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.36;
    points.push(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  polyline(ctx, points, true);
  fill(ctx, color);
}

/** Маркировка упаковочной коробки: «этой стороной вверх», «хрупкое» или штрихкод. */
function stamp(ctx: Ctx, kind: 'up' | 'fragile' | 'barcode', x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = ctx.fillStyle = 'rgba(66, 44, 24, 0.42)';
  ctx.lineWidth = 4;
  if (kind === 'up') {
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
  } else if (kind === 'fragile') {
    ctx.beginPath();   // бокал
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
    let bx = -44;
    [4, 2, 6, 3, 2, 5, 2, 4, 7, 2, 3, 5, 2, 4].forEach((width, i) => {
      if (i % 2 === 0) ctx.fillRect(bx, -18, width, 36);
      bx += width + 3;
    });
  }
  ctx.restore();
}

/** Рамка обшивки с заклёпками — общий мотив всех панелей. */
function hullFrame(ctx: Ctx, accent: string): void {
  roundRect(ctx, 20, 20, W - 40, H - 40, 18);
  stroke(ctx, INK, 6);
  roundRect(ctx, 30, 30, W - 60, H - 60, 12);
  stroke(ctx, accent, 4);
  const rivets = [
    [42, 42], [W / 2, 42], [W - 42, 42],
    [42, H / 2], [W - 42, H / 2],
    [42, H - 42], [W / 2, H - 42], [W - 42, H - 42],
  ];
  for (const [x, y] of rivets) {
    circle(ctx, x, y, 8);
    inked(ctx, '#d9e3ec', 3);
    circle(ctx, x - 2, y - 2, 2.5);
    fill(ctx, '#ffffff');
  }
}

function porthole(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(72, 182, 210, 0.55)');
  const cx = W / 2;
  const cy = Math.round(H * 0.44);
  const glassR = 122;

  // Металлический обод с заклёпками по кругу.
  circle(ctx, cx, cy, 158);
  inked(ctx, '#7d9ab0', 8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    circle(ctx, cx + Math.cos(a) * 140, cy + Math.sin(a) * 140, 8);
    inked(ctx, '#dce8f2', 3);
  }

  // Космос за стеклом.
  ctx.save();
  circle(ctx, cx, cy, glassR);
  ctx.clip();
  const sky = ctx.createLinearGradient(cx - glassR, cy - glassR, cx + glassR, cy + glassR);
  sky.addColorStop(0, '#131d3d');
  sky.addColorStop(1, '#2d2459');
  ctx.fillStyle = sky;
  ctx.fillRect(cx - glassR, cy - glassR, glassR * 2, glassR * 2);
  for (const [x, y, r] of [[-68, -56, 9], [62, -64, 7], [-52, 60, 6], [72, 46, 10], [10, -84, 5], [-88, 10, 5]]) {
    star(ctx, cx + x, cy + y, r, '#fff4b8');
  }

  // Планета: дальняя половина колец, шар, ближняя половина колец.
  const ring = (from: number, to: number, color: string, width: number) => {
    ctx.beginPath();
    ctx.ellipse(cx + 8, cy + 8, 90, 26, -0.35, from, to);
    stroke(ctx, color, width);
  };
  ring(Math.PI, Math.PI * 2, '#ffcf5c', 14);
  circle(ctx, cx + 8, cy + 8, 50);
  fill(ctx, '#ff7b54');
  circle(ctx, cx - 7, cy - 9, 24);
  fill(ctx, '#ffa65c');
  circle(ctx, cx + 8, cy + 8, 50);
  stroke(ctx, INK, 6);
  ring(0, Math.PI, '#ffe17d', 12);

  // Блик на стекле.
  ctx.beginPath();
  ctx.arc(cx, cy, glassR - 18, -2.55, -1.8);
  stroke(ctx, 'rgba(255, 255, 255, 0.45)', 12);
  ctx.restore();

  circle(ctx, cx, cy, glassR);
  stroke(ctx, INK, 8);

  drawTape(ctx, 100, 88, 128, 34, -0.38);
  stamp(ctx, 'barcode', 124, H - 104);
  stamp(ctx, 'up', W - 92, H - 104);
}

function controlPanel(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(245, 199, 61, 0.55)');
  roundRect(ctx, 56, 160, W - 112, 420, 22);
  inked(ctx, '#6f879c', 7);

  // Экран радара.
  const rx = 184;
  const ry = 287;
  roundRect(ctx, 84, 192, 200, 190, 14);
  inked(ctx, '#153b37', 7);
  for (const r of [26, 52, 74]) {
    circle(ctx, rx, ry, r);
    stroke(ctx, '#4ef2b8', 3);
  }
  polyline(ctx, [rx - 76, ry, rx + 76, ry]);
  ctx.stroke();
  polyline(ctx, [rx, ry - 76, rx, ry + 76]);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.arc(rx, ry, 74, -0.9, -0.2);
  fill(ctx, 'rgba(78, 242, 184, 0.28)');
  circle(ctx, rx + 36, ry - 28, 7);
  fill(ctx, '#fff16b');

  // Осциллограф.
  roundRect(ctx, 304, 192, 126, 190, 14);
  inked(ctx, '#1a2d47', 6);
  polyline(ctx, [318, 287, 340, 244, 362, 326, 384, 258, 404, 310, 418, 287]);
  stroke(ctx, '#63e6ff', 5);

  // Кнопки и рычаг.
  ['#ff595e', '#ffca3a', '#52d681', '#4cc9f0'].forEach((color, i) => {
    const x = 114 + i * 68;
    circle(ctx, x, 472, 24);
    inked(ctx, color, 6);
    circle(ctx, x - 7, 465, 7);
    fill(ctx, 'rgba(255, 255, 255, 0.45)');
  });
  roundRect(ctx, 376, 424, 36, 98, 12);
  inked(ctx, '#3a4a5c', 6);
  roundRect(ctx, 368, 444, 52, 28, 10);
  inked(ctx, '#ff595e', 6);

  stamp(ctx, 'barcode', 124, H - 96);
  stamp(ctx, 'fragile', W - 108, H - 96);
  drawTape(ctx, W - 96, 86, 118, 34, 0.34);
}

function hullPlates(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(99, 206, 232, 0.48)');
  roundRect(ctx, 52, 92, 192, 200, 14);
  inked(ctx, 'rgba(136, 166, 186, 0.65)', 6);
  roundRect(ctx, 266, 92, 194, 200, 14);
  inked(ctx, 'rgba(118, 148, 172, 0.62)', 6);
  label(ctx, 'КОСМО-01', 148, 192, '800 32px');

  // Значок планеты.
  circle(ctx, 363, 192, 38);
  inked(ctx, '#4cc9f0', 6);
  ctx.beginPath();
  ctx.ellipse(363, 192, 64, 18, -0.3, 0, Math.PI * 2);
  stroke(ctx, '#ffca3a', 8);

  // Маркировка коробки на свободном картоне.
  stamp(ctx, 'up', 128, 452);
  stamp(ctx, 'fragile', 244, 452);
  stamp(ctx, 'barcode', 368, 456);

  drawHazard(ctx, 44, H - 164, W - 88, 68, '#f5c73d', INK);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.strokeRect(44, H - 164, W - 88, 68);
  drawTape(ctx, W / 2, 56, 150, 32, 0.04);
}

function pipes(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(255, 148, 72, 0.5)');
  const outline = (x: number, y: number, w: number, h: number) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, w, h);
  };
  const pipe = (y: number, h: number, color: string, highlight: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(28, y, W - 56, h);
    ctx.fillStyle = highlight;
    ctx.fillRect(28, y + 6, W - 56, h * 0.28);
    outline(28, y, W - 56, h);
    for (const x of [130, 360]) {   // фланцы
      roundRect(ctx, x, y - 10, 26, h + 20, 6);
      inked(ctx, '#8fa4b8', 6);
    }
  };
  pipe(168, 56, '#46b5d1', '#9be7f5');
  pipe(540, 62, '#f28f3b', '#ffd099');
  ctx.fillStyle = '#46b5d1';
  ctx.fillRect(232, 224, 48, 316);   // вертикальная перемычка
  outline(232, 224, 48, 316);

  // Красный вентиль.
  const vx = 256;
  const vy = 382;
  circle(ctx, vx, vy, 62);
  stroke(ctx, INK, 18);
  stroke(ctx, '#ff4d5a', 10);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.35;
    polyline(ctx, [vx, vy, vx + Math.cos(a) * 60, vy + Math.sin(a) * 60]);
    stroke(ctx, INK, 14);
    stroke(ctx, '#ff4d5a', 7);
  }
  circle(ctx, vx, vy, 18);
  inked(ctx, '#ffca3a', 5);

  // Манометр.
  circle(ctx, 110, vy, 46);
  inked(ctx, '#f8f9fa', 6);
  ctx.beginPath();
  ctx.arc(110, vy, 33, -0.9, 0.25);
  stroke(ctx, '#ff595e', 7);
  polyline(ctx, [110, vy, 134, vy - 24]);
  stroke(ctx, INK, 5);

  drawTape(ctx, W - 86, H - 82, 124, 34, -0.28);
}

function hatch(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(255, 202, 58, 0.55)');
  roundRect(ctx, 84, 92, W - 168, 430, 52);
  inked(ctx, '#7c96aa', 8);
  roundRect(ctx, 114, 122, W - 228, 370, 36);
  inked(ctx, '#9bb4c7', 6);

  // Окошко, надпись и рукоять.
  roundRect(ctx, 176, 162, 160, 74, 18);
  inked(ctx, '#203657', 6);
  ctx.fillStyle = 'rgba(130, 224, 255, 0.45)';
  ctx.fillRect(194, 176, 48, 14);
  label(ctx, 'ОТСЕК-04', W / 2, 310, '800 30px');
  roundRect(ctx, 206, 374, 100, 32, 12);
  inked(ctx, '#ffca3a', 6);

  // Решётка вентиляции.
  roundRect(ctx, 96, 566, W - 192, 132, 14);
  inked(ctx, '#4c6073', 6);
  ctx.fillStyle = '#1f2b3a';
  for (let y = 588; y <= 678; y += 18) ctx.fillRect(118, y, W - 236, 9);

  drawTape(ctx, 84, 560, 104, 32, 0.45);
}

function starMap(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(76, 201, 240, 0.55)');
  roundRect(ctx, 54, 106, W - 108, 476, 22);
  inked(ctx, '#5f768c', 7);
  roundRect(ctx, 76, 130, W - 152, 428, 14);
  inked(ctx, '#142442', 7);

  // Сетка экрана.
  for (let x = 120; x < W - 80; x += 46) {
    polyline(ctx, [x, 132, x, 556]);
    stroke(ctx, 'rgba(76, 201, 240, 0.22)', 2);
  }
  for (let y = 176; y < 556; y += 46) {
    polyline(ctx, [78, y, W - 78, y]);
    stroke(ctx, 'rgba(76, 201, 240, 0.22)', 2);
  }

  // Пунктирный курс от голубой планеты к сырной луне с кратерами.
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(142, 456);
  ctx.quadraticCurveTo(234, 240, 366, 236);
  stroke(ctx, '#63f5b8', 5);
  ctx.restore();
  circle(ctx, 142, 456, 30);
  inked(ctx, '#4cc9f0', 5);
  circle(ctx, 366, 236, 42);
  inked(ctx, '#ffd94a', 5);
  for (const [x, y, r] of [[352, 222, 10], [382, 250, 8], [360, 256, 6]]) {
    circle(ctx, x, y, r);
    fill(ctx, '#e0aa24');
  }

  star(ctx, 210, 210, 8, '#ffffff');
  star(ctx, 302, 428, 10, '#fff3b0');
  star(ctx, 134, 242, 6, '#90e0ef');
  star(ctx, 250, 344, 7, '#ffffff');
  label(ctx, 'КУРС: СЫР-9', W / 2, 668, '700 30px', 'alphabetic');
  drawTape(ctx, W - 102, 110, 118, 32, 0.25);
}

function energyCells(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(82, 214, 129, 0.55)');
  roundRect(ctx, 64, 100, W - 128, 436, 18);
  inked(ctx, '#495c6e', 7);

  // Три колбы: уровень заряда, блик и деления.
  [0.72, 0.85, 0.94].forEach((level, i) => {
    const x = 104 + i * 112;
    const h = Math.round(332 * level);
    roundRect(ctx, x, 136, 78, 364, 20);
    inked(ctx, '#183338', 7);
    roundRect(ctx, x + 10, 488 - h, 58, h, 12);
    fill(ctx, i === 1 ? '#4cc9f0' : '#57f287');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x + 18, 162, 10, 290);
    for (let y = 190; y <= 440; y += 50) {
      polyline(ctx, [x + 12, y, x + 66, y]);
      stroke(ctx, INK, 4);
    }
  });

  // Знак «высокое напряжение».
  polyline(ctx, [122, 584, 174, 676, 70, 676], true);
  inked(ctx, '#ffca3a', 6);
  polyline(ctx, [128, 610, 108, 642, 122, 642, 114, 666, 138, 634, 123, 634], true);
  fill(ctx, INK);

  stamp(ctx, 'fragile', 356, 636);
  drawTape(ctx, 92, 104, 110, 32, -0.35);
}

function rocket(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(255, 110, 84, 0.55)');
  roundRect(ctx, 74, 96, W - 148, H - 192, 24);   // плакат
  inked(ctx, '#203159', 7);
  star(ctx, 134, 186, 10, '#fff3b0');
  star(ctx, 376, 206, 12, '#63e6ff');
  star(ctx, 256, 148, 8, '#ffffff');
  star(ctx, 142, 540, 8, '#ffffff');
  star(ctx, 370, 504, 9, '#ffca3a');

  ctx.save();
  ctx.translate(W / 2, H / 2 + 12);
  ctx.scale(1.15, 1.15);
  ctx.rotate(-0.28);

  // Пламя и стабилизаторы.
  polyline(ctx, [-26, 76, 0, 142, 26, 76], true);
  fill(ctx, '#ff7b29');
  polyline(ctx, [-14, 76, 0, 116, 14, 76], true);
  fill(ctx, '#ffe156');
  for (const s of [-1, 1]) {
    polyline(ctx, [s * 34, 20, s * 74, 72, s * 34, 72], true);
    inked(ctx, '#ff595e', 7);
  }

  // Корпус и красный нос: симметричный контур от острия через правый и левый борт.
  const hull = (bulgeX: number, bulgeY: number, halfWidth: number, baseY: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, -118);
    ctx.quadraticCurveTo(bulgeX, bulgeY, halfWidth, baseY);
    ctx.lineTo(-halfWidth, baseY);
    ctx.quadraticCurveTo(-bulgeX, bulgeY, 0, -118);
    ctx.closePath();
    inked(ctx, color, 7);
  };
  hull(56, -42, 40, 74, '#f5f7fa');
  hull(28, -82, 34, -52, '#ff595e');

  // Иллюминатор.
  circle(ctx, 0, -4, 24);
  inked(ctx, '#4cc9f0', 7);
  circle(ctx, -8, -10, 7);
  fill(ctx, '#ffffff');
  ctx.restore();

  drawTape(ctx, 100, 108, 98, 30, -0.58);
  drawTape(ctx, W - 100, H - 112, 98, 30, -0.58);
}

const PANELS = [porthole, controlPanel, hullPlates, pipes, hatch, starMap, energyCells, rocket];

/** Нарисовать панель номер variant (0–7) в прямоугольнике WALL_PANEL_W×WALL_PANEL_H от начала координат. */
export function drawSpacePanel(ctx: Ctx, variant: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  PANELS[variant](ctx);
}
