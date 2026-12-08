// Освещение лабораторного зала: ровный верхний люминесцентный свет + направленные тени
// от картонных стен, следующие за игроком с выравниванием по текселям (без дрожания краёв).

import * as THREE from 'three';

import { DEG, LIGHT_AZIMUTH, LIGHT_ELEVATION, SHADOW_MAP_SIZE, SHADOW_RADIUS } from '../config.ts';

/** Направление на источник света: азимут от севера по часовой и угол возвышения. */
const TO_LIGHT = new THREE.Vector3(
  Math.sin(LIGHT_AZIMUTH * DEG) * Math.cos(LIGHT_ELEVATION * DEG),
  Math.sin(LIGHT_ELEVATION * DEG),
  -Math.cos(LIGHT_AZIMUTH * DEG) * Math.cos(LIGHT_ELEVATION * DEG),
);

export class LabLighting {
  readonly group = new THREE.Group();
  private readonly keyLight: THREE.DirectionalLight;
  private readonly lightRight: THREE.Vector3;
  private readonly lightUp: THREE.Vector3;
  private readonly texelSize: number;
  private readonly lightDist: number;
  private readonly focus = new THREE.Vector3();

  constructor(
    mazeWidthUnits: number,
    mazeHeightUnits: number,
    maxTextureSize: number,
    shadowMapSize = SHADOW_MAP_SIZE,
  ) {
    const mapSize = Math.min(shadowMapSize, maxTextureSize);
    const radius = Math.min(SHADOW_RADIUS, Math.hypot(mazeWidthUnits, mazeHeightUnits) * 0.55 + 4);
    this.texelSize = (2 * radius) / mapSize;
    this.lightDist = Math.max(radius * 2.2, 60);

    this.lightRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), TO_LIGHT).normalize();
    this.lightUp = new THREE.Vector3().crossVectors(TO_LIGHT, this.lightRight);

    // Верхний холодно-белый свет лаборатории + тёплое отражение от картона и столешницы.
    this.group.add(new THREE.HemisphereLight(0xf2f8ff, 0x9b866d, 1.55));

    const key = new THREE.DirectionalLight(0xfffcf5, 2.15);
    key.castShadow = true;
    key.shadow.mapSize.set(mapSize, mapSize);
    const cam = key.shadow.camera;
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.near = 1;
    cam.far = this.lightDist * 2.2;
    cam.updateProjectionMatrix();
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.035;
    key.shadow.radius = 2.5;
    this.keyLight = key;

    this.group.add(key, key.target);
    this.update(mazeWidthUnits / 2, mazeHeightUnits / 2);
  }

  /** Сдвинуть область теней к игроку с шагом ровно в один тексель карты теней. */
  update(x: number, z: number): void {
    this.focus.set(x, 0, z);
    const rx = Math.round(this.focus.dot(this.lightRight) / this.texelSize) * this.texelSize;
    const ry = Math.round(this.focus.dot(this.lightUp) / this.texelSize) * this.texelSize;
    const rz = this.focus.dot(TO_LIGHT);

    this.keyLight.target.position
      .set(0, 0, 0)
      .addScaledVector(this.lightRight, rx)
      .addScaledVector(this.lightUp, ry)
      .addScaledVector(TO_LIGHT, rz);
    this.keyLight.position.copy(this.keyLight.target.position).addScaledVector(TO_LIGHT, this.lightDist);
    this.keyLight.target.updateMatrixWorld();
  }
}
