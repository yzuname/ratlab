// Столкновения игрока (круг) с клетками-изгородями и столбиками на плоскости. Чистая математика.
// Клетка (gx, gz) занимает квадрат [gx*T, (gx+1)*T] x [gz*T, (gz+1)*T].

export type SolidFn = (gx: number, gz: number) => boolean;
export interface Circle { x: number; z: number; r: number }
export interface Point { x: number; z: number }

/**
 * Сдвинуть круг на (dx, dz) со скольжением вдоль стен.
 * Длинный сдвиг режется на шаги, чтобы при просадке FPS нельзя было проскочить сквозь изгородь.
 */
export function moveCircle(
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  isSolid: SolidFn,
  tile: number,
): Point {
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / (radius * 0.5)));
  let p = { x, z };
  for (let i = 0; i < steps; i++) p = resolve(p.x + dx / steps, p.z + dz / steps, radius, isSolid, tile);
  return p;
}

/** Вытолкнуть круг из всех пересекающихся с ним клеток-изгородей. */
export function resolve(x: number, z: number, radius: number, isSolid: SolidFn, tile: number): Point {
  for (let iter = 0; iter < 4; iter++) {
    let pushed = false;
    const gx0 = Math.floor((x - radius) / tile);
    const gx1 = Math.floor((x + radius) / tile);
    const gz0 = Math.floor((z - radius) / tile);
    const gz1 = Math.floor((z + radius) / tile);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        if (!isSolid(gx, gz)) continue;
        const x0 = gx * tile;
        const z0 = gz * tile;
        const x1 = x0 + tile;
        const z1 = z0 + tile;
        const px = Math.min(Math.max(x, x0), x1);
        const pz = Math.min(Math.max(z, z0), z1);
        const ddx = x - px;
        const ddz = z - pz;
        const d2 = ddx * ddx + ddz * ddz;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-12) {
          const d = Math.sqrt(d2);
          const k = (radius - d) / d;
          x += ddx * k;
          z += ddz * k;
        } else {
          // центр внутри клетки — выталкиваем к ближайшей стороне
          const sides = [
            { depth: x - x0, ex: -1, ez: 0 },
            { depth: x1 - x, ex: 1, ez: 0 },
            { depth: z - z0, ex: 0, ez: -1 },
            { depth: z1 - z, ex: 0, ez: 1 },
          ];
          const s = sides.reduce((a, b) => (b.depth < a.depth ? b : a));
          x += s.ex * (s.depth + radius);
          z += s.ez * (s.depth + radius);
        }
        pushed = true;
      }
    }
    if (!pushed) break;
  }
  return { x, z };
}

/** Вытолкнуть круг из круглых препятствий (столбики). */
export function pushFromCircles(x: number, z: number, radius: number, obstacles: readonly Circle[]): Point {
  for (const o of obstacles) {
    const dx = x - o.x;
    const dz = z - o.z;
    const min = radius + o.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) continue;
    const d = Math.sqrt(d2);
    if (d < 1e-6) {
      x += min;
      continue;
    }
    x = o.x + (dx / d) * min;
    z = o.z + (dz / d) * min;
  }
  return { x, z };
}
