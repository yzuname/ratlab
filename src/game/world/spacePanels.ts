// Мультяшные рисунки «под космический корабль» поверх картонных стен: 8 панелей 512×512.

import { FONT, circle, drawHazard, drawTape, polyline, roundRect } from './canvas.ts';

const S = 512;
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
  roundRect(ctx, 20, 20, S - 40, S - 40, 18);
  stroke(ctx, INK, 6);
  roundRect(ctx, 30, 30, S - 60, S - 60, 12);
  stroke(ctx, accent, 4);
  for (const [x, y] of [[42, 42], [S - 42, 42], [42, S - 42], [S - 42, S - 42], [S / 2, 42], [S / 2, S - 42]]) {
    circle(ctx, x, y, 8);
    inked(ctx, '#d9e3ec', 3);
    circle(ctx, x - 2, y - 2, 2.5);
    fill(ctx, '#ffffff');
  }
}

function porthole(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(72, 182, 210, 0.55)');
  const cx = S / 2;
  const cy = S * 0.46;
  const glassR = 114;

  // Металлический обод с заклёпками по кругу.
  circle(ctx, cx, cy, 148);
  inked(ctx, '#7d9ab0', 8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    circle(ctx, cx + Math.cos(a) * 131, cy + Math.sin(a) * 131, 8);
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
  for (const [x, y, r] of [[-65, -52, 9], [58, -60, 7], [-48, 56, 6], [68, 42, 10], [10, -78, 5], [-82, 10, 5]]) {
    star(ctx, cx + x, cy + y, r, '#fff4b8');
  }

  // Планета: дальняя половина колец, шар, ближняя половина колец.
  const ring = (from: number, to: number, color: string, width: number) => {
    ctx.beginPath();
    ctx.ellipse(cx + 8, cy + 8, 84, 24, -0.35, from, to);
    stroke(ctx, color, width);
  };
  ring(Math.PI, Math.PI * 2, '#ffcf5c', 14);
  circle(ctx, cx + 8, cy + 8, 46);
  fill(ctx, '#ff7b54');
  circle(ctx, cx - 6, cy - 8, 22);
  fill(ctx, '#ffa65c');
  circle(ctx, cx + 8, cy + 8, 46);
  stroke(ctx, INK, 6);
  ring(0, Math.PI, '#ffe17d', 12);

  // Блик на стекле.
  ctx.beginPath();
  ctx.arc(cx, cy, glassR - 18, -2.55, -1.8);
  stroke(ctx, 'rgba(255, 255, 255, 0.45)', 12);
  ctx.restore();

  circle(ctx, cx, cy, glassR);
  stroke(ctx, INK, 8);

  drawTape(ctx, 92, 62, 120, 34, -0.38);
  stamp(ctx, 'up', S - 78, S - 72);
}

function controlPanel(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(245, 199, 61, 0.55)');
  roundRect(ctx, 56, 62, S - 112, 340, 22);
  inked(ctx, '#6f879c', 7);

  // Экран радара.
  const rx = 184;
  const ry = 170;
  roundRect(ctx, 84, 88, 200, 165, 14);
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
  roundRect(ctx, 304, 88, 126, 165, 14);
  inked(ctx, '#1a2d47', 6);
  polyline(ctx, [318, 170, 340, 130, 362, 206, 384, 142, 404, 192, 418, 170]);
  stroke(ctx, '#63e6ff', 5);

  // Кнопки и рычаг.
  ['#ff595e', '#ffca3a', '#52d681', '#4cc9f0'].forEach((color, i) => {
    const x = 114 + i * 68;
    circle(ctx, x, 316, 24);
    inked(ctx, color, 6);
    circle(ctx, x - 7, 309, 7);
    fill(ctx, 'rgba(255, 255, 255, 0.45)');
  });
  roundRect(ctx, 376, 276, 36, 94, 12);
  inked(ctx, '#3a4a5c', 6);
  roundRect(ctx, 368, 294, 52, 28, 10);
  inked(ctx, '#ff595e', 6);

  stamp(ctx, 'barcode', 118, S - 48);
  drawTape(ctx, S - 90, 56, 110, 32, 0.34);
}

function hullPlates(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(99, 206, 232, 0.48)');
  roundRect(ctx, 52, 58, 192, 168, 14);
  inked(ctx, 'rgba(136, 166, 186, 0.65)', 6);
  roundRect(ctx, 266, 58, 194, 168, 14);
  inked(ctx, 'rgba(118, 148, 172, 0.62)', 6);
  label(ctx, 'КОСМО-01', 148, 142, '800 32px');

  // Значок планеты.
  circle(ctx, 363, 142, 34);
  inked(ctx, '#4cc9f0', 6);
  ctx.beginPath();
  ctx.ellipse(363, 142, 58, 16, -0.3, 0, Math.PI * 2);
  stroke(ctx, '#ffca3a', 8);

  // Маркировка коробки на свободном картоне.
  stamp(ctx, 'up', 128, 300);
  stamp(ctx, 'fragile', 240, 300);
  stamp(ctx, 'barcode', 368, 304);

  drawHazard(ctx, 44, S - 118, S - 88, 54, '#f5c73d', INK);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.strokeRect(44, S - 118, S - 88, 54);
  drawTape(ctx, S / 2, 46, 150, 32, 0.04);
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
    ctx.fillRect(28, y, S - 56, h);
    ctx.fillStyle = highlight;
    ctx.fillRect(28, y + 6, S - 56, h * 0.28);
    outline(28, y, S - 56, h);
    for (const x of [130, 360]) {   // фланцы
      roundRect(ctx, x, y - 10, 26, h + 20, 6);
      inked(ctx, '#8fa4b8', 6);
    }
  };
  pipe(104, 48, '#46b5d1', '#9be7f5');
  pipe(318, 54, '#f28f3b', '#ffd099');
  ctx.fillStyle = '#46b5d1';
  ctx.fillRect(232, 152, 46, 166);   // вертикальная перемычка
  outline(232, 152, 46, 166);

  // Красный вентиль.
  const vx = 255;
  const vy = 236;
  circle(ctx, vx, vy, 54);
  stroke(ctx, INK, 18);
  stroke(ctx, '#ff4d5a', 10);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.35;
    polyline(ctx, [vx, vy, vx + Math.cos(a) * 52, vy + Math.sin(a) * 52]);
    stroke(ctx, INK, 14);
    stroke(ctx, '#ff4d5a', 7);
  }
  circle(ctx, vx, vy, 16);
  inked(ctx, '#ffca3a', 5);

  // Манометр.
  circle(ctx, 110, 236, 42);
  inked(ctx, '#f8f9fa', 6);
  ctx.beginPath();
  ctx.arc(110, 236, 30, -0.9, 0.25);
  stroke(ctx, '#ff595e', 7);
  polyline(ctx, [110, 236, 132, 214]);
  stroke(ctx, INK, 5);

  drawTape(ctx, S - 78, S - 56, 120, 32, -0.28);
}

function hatch(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(255, 202, 58, 0.55)');
  roundRect(ctx, 84, 58, S - 168, 290, 48);
  inked(ctx, '#7c96aa', 8);
  roundRect(ctx, 114, 88, S - 228, 230, 34);
  inked(ctx, '#9bb4c7', 6);

  // Окошко, надпись и рукоять.
  roundRect(ctx, 176, 114, 160, 62, 18);
  inked(ctx, '#203657', 6);
  ctx.fillStyle = 'rgba(130, 224, 255, 0.45)';
  ctx.fillRect(194, 126, 48, 12);
  label(ctx, 'ОТСЕК-04', S / 2, 224, '800 30px');
  roundRect(ctx, 206, 258, 100, 28, 12);
  inked(ctx, '#ffca3a', 6);

  // Решётка вентиляции.
  roundRect(ctx, 96, 374, S - 192, 82, 12);
  inked(ctx, '#4c6073', 6);
  ctx.fillStyle = '#1f2b3a';
  for (let y = 392; y <= 438; y += 15) ctx.fillRect(118, y, S - 236, 8);

  drawTape(ctx, 82, 370, 96, 30, 0.45);
}

function starMap(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(76, 201, 240, 0.55)');
  roundRect(ctx, 54, 66, S - 108, 316, 22);
  inked(ctx, '#5f768c', 7);
  roundRect(ctx, 76, 90, S - 152, 268, 14);
  inked(ctx, '#142442', 7);

  // Сетка экрана.
  for (let x = 120; x < S - 80; x += 46) {
    polyline(ctx, [x, 92, x, 356]);
    stroke(ctx, 'rgba(76, 201, 240, 0.22)', 2);
  }
  for (let y = 136; y < 356; y += 46) {
    polyline(ctx, [78, y, S - 78, y]);
    stroke(ctx, 'rgba(76, 201, 240, 0.22)', 2);
  }

  // Пунктирный курс от голубой планеты к сырной луне с кратерами.
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(138, 294);
  ctx.quadraticCurveTo(234, 150, 368, 162);
  stroke(ctx, '#63f5b8', 5);
  ctx.restore();
  circle(ctx, 138, 294, 28);
  inked(ctx, '#4cc9f0', 5);
  circle(ctx, 368, 162, 38);
  inked(ctx, '#ffd94a', 5);
  for (const [x, y, r] of [[355, 150, 9], [382, 174, 7], [362, 180, 5]]) {
    circle(ctx, x, y, r);
    fill(ctx, '#e0aa24');
  }

  star(ctx, 210, 146, 8, '#ffffff');
  star(ctx, 296, 282, 10, '#fff3b0');
  star(ctx, 134, 158, 6, '#90e0ef');
  label(ctx, 'КУРС: СЫР-9', S / 2, 434, '700 28px', 'alphabetic');
  drawTape(ctx, S - 102, 74, 114, 30, 0.25);
}

function energyCells(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(82, 214, 129, 0.55)');
  roundRect(ctx, 64, 72, S - 128, 280, 18);
  inked(ctx, '#495c6e', 7);

  // Три колбы: уровень заряда, блик и деления.
  [0.72, 0.85, 0.94].forEach((level, i) => {
    const x = 104 + i * 112;
    const h = Math.round(188 * level);
    roundRect(ctx, x, 104, 78, 216, 20);
    inked(ctx, '#183338', 7);
    roundRect(ctx, x + 10, 306 - h, 58, h, 12);
    fill(ctx, i === 1 ? '#4cc9f0' : '#57f287');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x + 18, 124, 10, 156);
    for (let y = 148; y <= 270; y += 34) {
      polyline(ctx, [x + 12, y, x + 66, y]);
      stroke(ctx, INK, 4);
    }
  });

  // Знак «высокое напряжение».
  polyline(ctx, [118, 374, 164, 452, 72, 452], true);
  inked(ctx, '#ffca3a', 6);
  polyline(ctx, [123, 396, 106, 424, 118, 424, 112, 444, 132, 416, 119, 416], true);
  fill(ctx, INK);

  stamp(ctx, 'fragile', 354, 418);
  drawTape(ctx, 90, 74, 106, 30, -0.35);
}

function rocket(ctx: Ctx): void {
  hullFrame(ctx, 'rgba(255, 110, 84, 0.55)');
  roundRect(ctx, 74, 64, S - 148, S - 134, 24);   // плакат
  inked(ctx, '#203159', 7);
  star(ctx, 134, 128, 10, '#fff3b0');
  star(ctx, 376, 136, 12, '#63e6ff');
  star(ctx, 146, 342, 8, '#ffffff');
  star(ctx, 368, 318, 9, '#ffca3a');

  ctx.save();
  ctx.translate(S / 2, S / 2 + 8);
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

  drawTape(ctx, 100, 76, 94, 28, -0.58);
  drawTape(ctx, S - 100, S - 82, 94, 28, -0.58);
}

const PANELS = [porthole, controlPanel, hullPlates, pipes, hatch, starMap, energyCells, rocket];

/** Нарисовать панель номер variant (0–7) в квадрате 512×512 от начала координат. */
export function drawSpacePanel(ctx: Ctx, variant: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  PANELS[variant](ctx);
}
