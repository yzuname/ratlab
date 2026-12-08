// Чистая математика камеры для портретных экранов, виртуального стика и пропорционального движения.

const DEG = Math.PI / 180;

export const PORTRAIT_MAX_FOV = 110;
export const STICK_DEADZONE = 0.1;
export const STICK_RUN_THRESHOLD = 0.85;

export interface StickState {
  readonly forward: number;
  readonly side: number;
  readonly run: boolean;
}

export interface StickEvaluation extends StickState {
  readonly knobX: number;
  readonly knobY: number;
  readonly magnitude: number;
}

export const ZERO_STICK: StickState = { forward: 0, side: 0, run: false };

/**
 * Вертикальный угол обзора (в градусах) для заданного соотношения сторон экрана.
 * В альбомной ориентации (aspect >= 1) сохраняет базовый FOV; в портретной (aspect < 1)
 * расширяет вертикальный FOV так, чтобы горизонтальный обзор оставался ~baseFov (65–75°),
 * ограничивая сверху значением maxFov против сильных искажений перспективы.
 */
export function computeCameraFov(aspect: number, baseFov: number, maxFov = PORTRAIT_MAX_FOV): number {
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= 1) return baseFov;
  const halfRad = (baseFov * 0.5) * DEG;
  const verticalRad = 2 * Math.atan(Math.tan(halfRad) / aspect);
  return Math.min(maxFov, Math.max(baseFov, verticalRad / DEG));
}

/**
 * Переводит смещение пальца от центра стика (dx, dy в пикселях; dy < 0 — вверх)
 * в оси движения forward/side в диапазоне [-1, 1], флаг бега и положение ручки стика.
 */
export function evaluateStick(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = STICK_DEADZONE,
  runThreshold = STICK_RUN_THRESHOLD,
): StickEvaluation {
  if (maxRadius <= 0) return { forward: 0, side: 0, run: false, knobX: 0, knobY: 0, magnitude: 0 };
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return { forward: 0, side: 0, run: false, knobX: 0, knobY: 0, magnitude: 0 };

  const clampedDist = Math.min(dist, maxRadius);
  const ux = dx / dist;
  const uy = dy / dist;
  const knobX = ux * clampedDist;
  const knobY = uy * clampedDist;

  const raw = clampedDist / maxRadius;
  if (raw <= deadzone) {
    return { forward: 0, side: 0, run: false, knobX, knobY, magnitude: 0 };
  }

  const magnitude = Math.min(1, (raw - deadzone) / (1 - deadzone));
  return {
    forward: -uy * magnitude,
    side: ux * magnitude,
    run: raw > runThreshold,
    knobX,
    knobY,
    magnitude,
  };
}

/** Ограничивает ось ввода в диапазоне [-1, 1]. */
export function clampAxis(value: number): number {
  return Math.max(-1, Math.min(1, value));
}

/**
 * Преобразует оси forward/side в целевую скорость (vx, vz) по базису взгляда игрока.
 * Вектор короче единицы сохраняет пропорциональную длину (спокойный шаг от лёгкого наклона стика),
 * вектор длиннее единицы (например, W+D на клавиатуре) нормируется до 1.
 */
export function scaleMoveVector(
  fx: number,
  fz: number,
  rx: number,
  rz: number,
  forward: number,
  side: number,
  speed: number,
): { vx: number; vz: number } {
  const tx = fx * forward + rx * side;
  const tz = fz * forward + rz * side;
  const len = Math.hypot(tx, tz);
  if (len === 0) return { vx: 0, vz: 0 };
  const scale = Math.min(1, len);
  const factor = (scale / len) * speed;
  return { vx: tx * factor, vz: tz * factor };
}
