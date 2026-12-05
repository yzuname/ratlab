// Собирает вершины (позиция, нормаль, UV, цвет) в BufferGeometry Three.js.
// Карты нормалей Three.js строит по производным UV, отдельные касательные не нужны.

import * as THREE from 'three';

export type V3 = THREE.Vector3;
export type RGB = readonly [number, number, number];

export const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export class MeshBuilder {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly idx: number[] = [];

  get count(): number { return this.pos.length / 3; }

  vertex(p: V3, n: V3, u: number, v: number, shade = 1): number {
    return this.vertexRGB(p, n, u, v, shade, shade, shade);
  }

  vertexRGB(p: V3, n: V3, u: number, v: number, r: number, g: number, b: number): number {
    this.pos.push(p.x, p.y, p.z);
    this.nrm.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.col.push(r, g, b);
    return this.count - 1;
  }

  /** a-b-c-d против часовой стрелки, если смотреть на лицевую сторону. */
  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, a, c, d);
  }

  /** Прямоугольник по углу и двум сторонам; нормаль = u × v. UV — в единицах сцены / uvScale. */
  rect(origin: V3, u: V3, v: V3, uvScale: number, shade = 1): void {
    this.rectRGB(origin, u, v, uvScale, [shade, shade, shade]);
  }

  /** Прямоугольник с произвольным RGB-оттенком вершин. */
  rectRGB(origin: V3, u: V3, v: V3, uvScale: number, rgb: RGB): void {
    const n = new THREE.Vector3().crossVectors(u, v).normalize();
    const lu = u.length() / uvScale;
    const lv = v.length() / uvScale;
    const a = this.vertexRGB(origin, n, 0, 0, rgb[0], rgb[1], rgb[2]);
    const b = this.vertexRGB(origin.clone().add(u), n, lu, 0, rgb[0], rgb[1], rgb[2]);
    const c = this.vertexRGB(origin.clone().add(u).add(v), n, lu, lv, rgb[0], rgb[1], rgb[2]);
    const d = this.vertexRGB(origin.clone().add(v), n, 0, lv, rgb[0], rgb[1], rgb[2]);
    this.quad(a, b, c, d);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);   // Three.js сам выберет 32-битные индексы, если вершин больше 65 535
    g.computeBoundingSphere();
    return g;
  }
}

/** Горизонтальный прямоугольник, лицом вверх. */
export function addGroundRect(
  mb: MeshBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  uvScale: number,
  rgb: RGB = [1, 1, 1],
): void {
  mb.rectRGB(v3(x0, y, z1), v3(x1 - x0, 0, 0), v3(0, 0, z0 - z1), uvScale, rgb);
}

/** Параллелепипед по центру, осям (right × up = n) и полуразмерам. */
export function addBox(
  mb: MeshBuilder,
  c: V3,
  right: V3,
  n: V3,
  hw: number,
  hh: number,
  hd: number,
  rgb: RGB = [1, 1, 1],
): void {
  const up = v3(0, 1, 0);
  const at = (r: number, u: number, d: number) =>
    c.clone().addScaledVector(right, r).addScaledVector(up, u).addScaledVector(n, d);
  const R = right.clone().multiplyScalar(2 * hw);
  const U = up.clone().multiplyScalar(2 * hh);
  const D = n.clone().multiplyScalar(2 * hd);
  mb.rectRGB(at(-hw, -hh, hd), R, U, 1, rgb);                    // перед
  mb.rectRGB(at(hw, -hh, -hd), R.clone().negate(), U, 1, rgb);   // зад
  mb.rectRGB(at(hw, -hh, hd), D.clone().negate(), U, 1, rgb);    // правый бок
  mb.rectRGB(at(-hw, -hh, -hd), D, U, 1, rgb);                   // левый бок
  mb.rectRGB(at(-hw, hh, hd), R, D.clone().negate(), 1, rgb);    // верх
  mb.rectRGB(at(-hw, -hh, -hd), R, D, 1, rgb);                   // низ
}

/** У каждого четырёхугольника UV от (0,0) до (1,1) — для табличек с текстурой на всю площадь. */
export function normalizeQuadUVs(g: THREE.BufferGeometry): void {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 4) {
    uv.setXY(i, 0, 0);
    uv.setXY(i + 1, 1, 0);
    uv.setXY(i + 2, 1, 1);
    uv.setXY(i + 3, 0, 1);
  }
  uv.needsUpdate = true;
}
