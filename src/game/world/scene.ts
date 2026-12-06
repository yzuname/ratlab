// Мелкие помощники сборки сцены Three.js.

import * as THREE from 'three';

export type Shadow = 'none' | 'cast' | 'receive' | 'both';

export function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  shadow: Shadow = 'none',
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = shadow === 'cast' || shadow === 'both';
  m.receiveShadow = shadow === 'receive' || shadow === 'both';
  m.position.set(x, y, z);
  return m;
}

/** Материал, светящийся собственной текстурой: читается и в тени картонных стен. */
export function litMaterial(texture: THREE.Texture, glow: number, roughness: number, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: glow, roughness, metalness,
  });
}

/** Убрать поддерево из сцены и освободить его геометрии, материалы и их текстуры — кроме общих материалов keep. */
export function disposeTree(root: THREE.Object3D, keep: ReadonlySet<THREE.Material>): void {
  root.traverse((o) => {
    if (o instanceof THREE.Light) o.dispose();
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
      if (keep.has(m)) continue;
      m.map?.dispose();
      m.dispose();
    }
  });
  root.removeFromParent();
}
