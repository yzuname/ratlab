// Чистый расчёт графического профиля (десктоп / смартфон) без зависимостей от Three.js и DOM.

export const DESKTOP_MAX_DPR = 2;
export const MOBILE_MAX_DPR = 1.5;

export const DESKTOP_SHADOW_MAP_SIZE = 2048;
export const MOBILE_SHADOW_MAP_SIZE = 1024;

export const DESKTOP_MAX_ANISOTROPY = 8;
export const MOBILE_MAX_ANISOTROPY = 4;

export const DESKTOP_WALL_MAP_SIZE = 640;
export const MOBILE_WALL_MAP_SIZE = 384;

export interface GraphicsProfileInput {
  mobile: boolean;
  devicePixelRatio: number;
  maxTextureSize: number;
  maxAnisotropy: number;
}

export interface GraphicsProfile {
  readonly mobile: boolean;
  readonly pixelRatio: number;
  readonly shadowMapSize: number;
  readonly anisotropy: number;
  readonly wallMapSize: number;
}

/**
 * Рассчитывает лимиты рендеринга (DPR, карту теней, анизотропию и разрешение настенных карт)
 * с учётом типа устройства и реальных аппаратных ограничений WebGL.
 */
export function computeGraphicsProfile(input: GraphicsProfileInput): GraphicsProfile {
  const { mobile } = input;
  const maxDpr = mobile ? MOBILE_MAX_DPR : DESKTOP_MAX_DPR;
  const rawDpr = Number.isFinite(input.devicePixelRatio) && input.devicePixelRatio > 0 ? input.devicePixelRatio : 1;
  const pixelRatio = Math.min(maxDpr, Math.max(1, rawDpr));

  const maxTex = Number.isFinite(input.maxTextureSize) && input.maxTextureSize > 0
    ? Math.floor(input.maxTextureSize)
    : DESKTOP_SHADOW_MAP_SIZE;
  const targetShadow = mobile ? MOBILE_SHADOW_MAP_SIZE : DESKTOP_SHADOW_MAP_SIZE;
  const shadowMapSize = Math.min(targetShadow, maxTex);

  const targetWallMap = mobile ? MOBILE_WALL_MAP_SIZE : DESKTOP_WALL_MAP_SIZE;
  const wallMapSize = Math.min(targetWallMap, maxTex);

  const maxAniso = Number.isFinite(input.maxAnisotropy) && input.maxAnisotropy >= 1
    ? Math.floor(input.maxAnisotropy)
    : 1;
  const targetAniso = mobile ? MOBILE_MAX_ANISOTROPY : DESKTOP_MAX_ANISOTROPY;
  const anisotropy = Math.max(1, Math.min(targetAniso, maxAniso));

  return {
    mobile,
    pixelRatio,
    shadowMapSize,
    anisotropy,
    wallMapSize,
  };
}
