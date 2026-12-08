// «Физика» лабораторного мира в одном месте.
// 1 клетка схемы = TILE (2.0 ед. сцены) ≈ 20 см реального настольного лабиринта для крысы.

export const TILE = 2.0;              // сторона клетки в единицах 3D-сцены
export const TILE_METERS = 0.2;       // реальный размер клетки лабиринта (20 см)
export const WALL_HEIGHT = 3.1;       // высота картонных стенок (~31 см) — крысе не заглянуть поверх
export const EYE_HEIGHT = 0.82;       // уровень глаз лабораторной крысы (~8 см от стола)
export const PLAYER_RADIUS = 0.32;

export const WALK_SPEED = 2.1;        // шустрый крысиный шаг
export const RUN_SPEED = 4.4;         // крысиный бег
export const ACCELERATION = 14.0;     // резвый старт и остановка
export const MOUSE_SENSITIVITY = 0.12;   // градусов на пиксель
export const TOUCH_LOOK_SENSITIVITY = 0.35;  // градусов на пиксель свайпа на сенсорном экране
export const TURN_SPEED = 125;           // поворот стрелками, градусов в секунду
export const TURN_ACCELERATION = 14;
export const STRIDE = 0.44;              // короткий семенящий шаг: покачивание головы и цокот лапок
export const HEAD_BOB = 0.026;
export const FIELD_OF_VIEW = 68;         // широкий угол обзора грызуна (по вертикали)

export const LIGHT_AZIMUTH = 152;        // направление верхних ламп лаборатории
export const LIGHT_ELEVATION = 64;       // высокий верхний свет — чёткие тени на столе
export const SHADOW_MAP_SIZE = 2048;     // карта теней вокруг игрока (с учётом лимита WebGL)
export const SHADOW_RADIUS = 26;         // полуширина области теней вокруг игрока

export const LAB_FOG = [0.80, 0.85, 0.89] as const;   // лёгкая дымка большого помещения лаборатории (sRGB)

export const DEG = Math.PI / 180;
