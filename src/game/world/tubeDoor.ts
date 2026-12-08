// Трубы ускоренного прохода, как в лабиринтах для хомяков: раздвижная дверца с кодовым замком
// на стене, устье за створками и полупрозрачная цветная труба с кольцами над стенами.

import * as THREE from 'three';

import type { TubeDoor } from '../../core/tubes.ts';
import { FONT, drawHazard, polyline } from './canvas.ts';
import { dir3, tileCenter3 } from './coords.ts';
import { doorFacade, drawLockScreen } from './doorScreen.ts';
import { litMaterial, mesh } from './scene.ts';
import { TubeRideTrack, tubeCurves } from './tubeRide.ts';
import { TUBE_THEMES, landingMatTexture, ribbedTubeTexture, tubeMouthTexture, type TubeTheme } from './tubeTextures.ts';

const PX_W = 512;
const PX_H = 640;
const DOOR_W = 1.48;
const DOOR_H = 1.96;
const FRAME_THICK = 0.085;
const FRAME_DEPTH = 0.12;
const MOUTH_Y = 0.96;
const TUBE_RADIUS = 0.44;

function paintDoor(ctx: CanvasRenderingContext2D, door: TubeDoor, theme: TubeTheme): void {
  const W = PX_W;
  const H = PX_H;

  // Створки.
  ctx.fillStyle = '#243a4d';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2f4c63';
  ctx.strokeStyle = '#142330';
  ctx.lineWidth = 4;
  for (const x of [16, W / 2 + 10]) {
    ctx.fillRect(x, 18, W / 2 - 26, H - 84);
    ctx.strokeRect(x, 18, W / 2 - 26, H - 84);
  }

  // Вывеска в цвете трубы.
  ctx.fillStyle = '#132433';
  ctx.fillRect(28, 28, W - 56, 78);
  ctx.strokeStyle = theme.main;
  ctx.lineWidth = 5;
  ctx.strokeRect(28, 28, W - 56, 78);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.light;
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText('ТРУБА · СРЕЗКА', W / 2, 54);
  ctx.fillStyle = theme.ring;
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText(`ЭКОНОМИЯ: −${door.skipSteps} ШАГОВ`, W / 2, 88);

  drawHazard(ctx, 0, H - 46, W, 46, theme.ring, '#1a2736');

  // Стык створок.
  ctx.fillStyle = '#111e2b';
  ctx.fillRect(W / 2 - 5, 114, 10, H - 160);
  ctx.strokeStyle = '#5c85a3';
  ctx.lineWidth = 2;
  polyline(ctx, [W / 2 - 6, 114, W / 2 - 6, H - 46]);
  ctx.stroke();
  polyline(ctx, [W / 2 + 6, 114, W / 2 + 6, H - 46]);
  ctx.stroke();

  drawLockScreen(ctx, door, 198, {
    accent: theme.main, led: theme.ring, text: theme.light, lockedLabel: 'КОД ТУННЕЛЯ', openLabel: 'ТРУБА ОТКРЫТА',
  });
}

/** Створка уезжает в боковой паз рамы: видимая часть сужается, рисунок не растягивается. side: −1 — левая, 1 — правая. */
function slideLeaf(geom: THREE.BufferGeometry, side: number, slide: number): void {
  const half = DOOR_W / 2;
  const visible = Math.max(0.001, (1 - slide) * half);
  const x = side < 0 ? [-half, -half + visible] : [half - visible, half];
  const u = side < 0 ? [0.5 * slide, 0.5] : [0.5, 1 - 0.5 * slide];
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const uv = geom.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < 4; i++) {   // вершины плоскости: чётные — левый край, нечётные — правый
    pos.setX(i, x[i % 2]);
    uv.setX(i, u[i % 2]);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
}

interface Entry {
  door: TubeDoor;
  leaves: THREE.Mesh[];
  outerTube: THREE.Mesh;
  rideTube: THREE.Mesh;   // полная верхняя труба с подсветкой, видна только во время пролёта
  shaftTube: THREE.Mesh;  // непрозрачное колено внутри картонной стены, видно только во время пролёта
  mouth: THREE.MeshStandardMaterial;
  track: TubeRideTrack;
  refresh: () => void;
  slide: number;
}

export class TubeDoorsVisual {
  readonly group = new THREE.Group();
  private readonly entries: Entry[] = [];
  private glowTime = 0;

  constructor(doors: readonly TubeDoor[], anisotropy: number) {
    const pillarGeom = new THREE.BoxGeometry(FRAME_THICK, DOOR_H + FRAME_THICK, FRAME_DEPTH);
    const lintelGeom = new THREE.BoxGeometry(DOOR_W + FRAME_THICK * 2, FRAME_THICK, FRAME_DEPTH);
    const backGeom = new THREE.PlaneGeometry(DOOR_W - 0.02, DOOR_H - 0.02);
    const mouthGeom = new THREE.CircleGeometry(0.56, 32);
    // Уплощаем муфту и защёлки по Z, чтобы они целиком прятались за закрытыми створками (z = FRAME_DEPTH * 0.85 = 0.102).
    const collarGeom = new THREE.TorusGeometry(0.57, 0.075, 14, 32).scale(1, 1, 0.42);
    const tabGeom = new THREE.BoxGeometry(0.11, 0.14, 0.055);
    const ringGeom = new THREE.TorusGeometry(TUBE_RADIUS + 0.035, 0.052, 10, 22);
    const flangeGeom = new THREE.TorusGeometry(TUBE_RADIUS + 0.045, 0.068, 12, 24).rotateX(Math.PI / 2);
    const matGeom = new THREE.PlaneGeometry(1.24, 1.24).rotateX(-Math.PI / 2);
    const backMat = new THREE.MeshStandardMaterial({ color: 0x162533, roughness: 0.72, metalness: 0.18 });
    const zAxis = new THREE.Vector3(0, 0, 1);

    doors.forEach((door, index) => {
      const theme = TUBE_THEMES[index % TUBE_THEMES.length];
      const frameMat = new THREE.MeshStandardMaterial({ color: theme.main, roughness: 0.35, metalness: 0.08 });
      const ringMat = new THREE.MeshStandardMaterial({ color: theme.ring, roughness: 0.32, metalness: 0.08 });

      // Рама дверцы и тёмная ниша за створками.
      const frame = new THREE.Group();
      frame.position.set(door.face.x, 0, door.face.z);
      frame.rotation.y = Math.atan2(door.face.nx, door.face.nz);
      const pillarX = (DOOR_W + FRAME_THICK) / 2;
      const pillarY = (DOOR_H + FRAME_THICK) / 2;
      frame.add(
        mesh(pillarGeom, frameMat, 'both', -pillarX, pillarY, FRAME_DEPTH / 2),
        mesh(pillarGeom, frameMat, 'both', pillarX, pillarY, FRAME_DEPTH / 2),
        mesh(lintelGeom, frameMat, 'both', 0, DOOR_H + FRAME_THICK / 2, FRAME_DEPTH / 2),
        mesh(backGeom, backMat, 'none', 0, DOOR_H / 2, 0.015),
      );

      // Устье трубы с муфтой и защёлками.
      const mouth = litMaterial(tubeMouthTexture(theme, anisotropy), 0.34, 0.3);
      frame.add(mesh(mouthGeom, mouth, 'none', 0, MOUTH_Y, 0.026), mesh(collarGeom, ringMat, 'none', 0, MOUTH_Y, 0.052));
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const tab = mesh(tabGeom, ringMat, 'none', Math.cos(a) * 0.62, MOUTH_Y + Math.sin(a) * 0.62, 0.052);
        tab.rotation.z = a;
        frame.add(tab);
      }

      // Две створки с общим фасадом.
      const facade = doorFacade(door, PX_W, PX_H, anisotropy, (ctx) => paintDoor(ctx, door, theme));
      const leafMat = litMaterial(facade.texture, 0.24, 0.56, 0.1);
      const leaves = [-1, 1].map((side) => {
        const geom = new THREE.PlaneGeometry(DOOR_W / 2, DOOR_H);
        slideLeaf(geom, side, 0);
        return mesh(geom, leafMat, 'receive', 0, DOOR_H / 2, FRAME_DEPTH * 0.85);
      });
      frame.add(...leaves);
      this.group.add(frame);

      // Труба: колено внутри стены и полупрозрачная дуга над картонным лабиринтом.
      const curves = tubeCurves(door, index, MOUTH_Y);
      const tubeMesh = (
        curve: THREE.CatmullRomCurve3,
        segments: number,
        sides: number,
        repeat: number,
        look: THREE.MeshStandardMaterialParameters,
        solid = false,
      ) => {
        const texture = ribbedTubeTexture(theme, anisotropy, solid);
        texture.repeat.set(repeat, 1);
        const material = new THREE.MeshStandardMaterial({
          map: texture,
          transparent: !solid,
          side: solid ? THREE.BackSide : THREE.DoubleSide,
          depthWrite: solid,
          metalness: 0.04,
          ...look,
        });
        return mesh(new THREE.TubeGeometry(curve, segments, TUBE_RADIUS, sides), material);
      };
      const outerLength = curves.outer.getLength();
      const outerTube = tubeMesh(curves.outer, 56, 16, Math.max(4, Math.round(outerLength / 1.5)), { opacity: 0.86, roughness: 0.24 });
      const rideTube = tubeMesh(curves.outer, 76, 18, Math.max(5, Math.round(outerLength / 1.4)), {
        opacity: 0.88, roughness: 0.22, emissive: theme.main, emissiveIntensity: 0.18,
      });
      const shaftTube = tubeMesh(
        curves.shaft, 28, 18, Math.max(2, Math.round(curves.shaft.getLength() / 1.4)),
        { roughness: 0.28, emissive: theme.main, emissiveIntensity: 0.26 }, true,
      );
      rideTube.visible = false;
      shaftTube.visible = false;
      this.group.add(outerTube, rideTube, shaftTube);

      // Посадочный фланец на верхнем срезе картонной стены и соединительные кольца вдоль дуги.
      this.group.add(mesh(flangeGeom, ringMat, 'cast', curves.wallExit.x, curves.wallExit.y + 0.02, curves.wallExit.z));
      const rings = Math.max(4, Math.floor(outerLength / 2.6));
      for (let r = 1; r <= rings; r++) {
        const ring = mesh(ringGeom, ringMat, 'cast');
        ring.position.copy(curves.outer.getPointAt(r / rings));
        ring.quaternion.setFromUnitVectors(zAxis, curves.outer.getTangentAt(r / rings).normalize());
        this.group.add(ring);
      }

      const matMaterial = new THREE.MeshBasicMaterial({ map: landingMatTexture(theme, anisotropy), transparent: true, depthWrite: false });
      const landing = tileCenter3(door.targetCell);
      this.group.add(mesh(matGeom, matMaterial, 'none', landing.x, 0.014, landing.z));

      const track = new TubeRideTrack(curves.ride, dir3(door.targetFacing));
      this.entries.push({ door, leaves, outerTube, rideTube, shaftTube, mouth, track, refresh: facade.refresh, slide: 0 });
    });
  }

  /** Показать полную трубу на время пролёта внутри неё и вернуть траекторию камеры. */
  startRide(door: TubeDoor): TubeRideTrack {
    this.showRide(door);
    return this.entries.find((e) => e.door === door)!.track;
  }

  endRide(): void {
    this.showRide(undefined);
  }

  /** Положение створок, свечение устья и табло — по состоянию дверец. */
  sync(dt: number): void {
    this.glowTime += dt;
    for (const e of this.entries) {
      const p = e.door.openProgress;
      const slide = p * p * (3 - 2 * p);   // smoothstep
      if (slide !== e.slide) {
        e.slide = slide;
        e.leaves.forEach((leaf, i) => {
          leaf.visible = slide < 0.995;
          slideLeaf(leaf.geometry, i === 0 ? -1 : 1, slide);
        });
      }
      if (p > 0.2) e.mouth.emissiveIntensity = 0.34 + Math.sin(this.glowTime * 4.2) * 0.08;
      e.refresh();
    }
  }

  private showRide(door: TubeDoor | undefined): void {
    for (const e of this.entries) {
      const riding = e.door === door;
      e.rideTube.visible = riding;
      e.shaftTube.visible = riding;
      e.outerTube.visible = !riding;
    }
  }
}
