// Оболочка приложения: рендерер, состояния (меню → загрузка → испытание ⇄ пауза → победа) и главный цикл.

import * as THREE from 'three';

import { computeCameraFov } from './core/controls.ts';
import { computeGraphicsProfile, type GraphicsProfile } from './core/graphics.ts';
import type { TrainingFactor } from './core/hints.ts';
import type { Maze } from './core/maze.ts';
import { FIELD_OF_VIEW, LAB_FOG } from './game/config.ts';
import { Sounds } from './game/sounds.ts';
import { Input } from './game/input.ts';
import { GameSession } from './game/session.ts';
import { SharedResources } from './game/world/world.ts';
import type { MazeEntry } from './mazes.ts';
import { el, formatTime } from './ui/dom.ts';
import { Hud, Overlay } from './ui/hud.ts';
import { MainMenu } from './ui/menu.ts';

type State = 'menu' | 'loading' | 'playing' | 'paused' | 'won';

/** Параметры отладки из адреса страницы: ?maze=03-korolevskiy&at=23,19,90,0&autowalk&speed=1000000&seed=42&factor=7 */
export interface DebugOptions {
  maze?: string;
  at?: number[];
  autowalk: boolean;
  speed: number;
  seed?: number;
  factor?: TrainingFactor;
}

export class App {
  private readonly root: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 450);
  private readonly input: Input;
  private readonly menu: MainMenu;
  private readonly hud: Hud;
  private readonly overlay = new Overlay();
  private readonly loading = el('div', { className: 'loading hidden', text: 'Подготовка стенда…' });
  private readonly debug: DebugOptions;
  private readonly controller = new AbortController();
  private readonly resizeObserver?: ResizeObserver;

  private resources?: SharedResources;
  private sounds?: Sounds;
  private session?: GameSession;
  private graphics: GraphicsProfile;
  private state: State = 'menu';
  private contextLost = false;
  private needsAudioResume = false;
  private viewportW = 0;
  private viewportH = 0;
  private viewportDpr = 0;
  private lastTime = 0;
  private lockLostAt = 0;
  private loadToken = 0;

  constructor(root: HTMLElement, entries: MazeEntry[], debug: DebugOptions) {
    this.root = root;
    this.debug = debug;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: debug.maze !== undefined });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.graphics = this.resolveGraphicsProfile(false);
    const canvas = this.renderer.domElement;
    canvas.className = 'view';
    canvas.tabIndex = 0;

    const labAir = new THREE.Color().setRGB(LAB_FOG[0], LAB_FOG[1], LAB_FOG[2], THREE.SRGBColorSpace);
    this.scene.background = labAir;
    this.scene.fog = new THREE.FogExp2(labAir, 0.0045);

    this.hud = new Hud({
      onPause: () => {
        if (this.state === 'playing') this.pause();
      },
      onDoorDigit: (d) => {
        if (this.state !== 'playing' || !this.session) return;
        this.session.typeDoorDigit(d);
        this.hud.updateDoor(this.session.hudDoor);
      },
      onDoorBackspace: () => {
        if (this.state !== 'playing' || !this.session) return;
        this.session.backspaceDoor();
        this.hud.updateDoor(this.session.hudDoor);
      },
      onDoorSubmit: () => {
        if (this.state !== 'playing' || !this.session) return;
        this.session.submitDoor();
        this.hud.updateDoor(this.session.hudDoor);
      },
    });
    this.input = new Input(canvas, (touch) => this.applyTouchMode(touch));
    this.applyTouchMode(this.input.touchMode);
    this.menu = new MainMenu(entries, (maze, factor) => this.startMaze(maze, true, factor), debug.factor);
    root.append(canvas, this.input.touch.root, this.hud.root, this.overlay.root, this.menu.root, this.loading);

    const { signal } = this.controller;
    const resumeAudioOnGesture = () => {
      if (!this.sounds) return;
      if (this.needsAudioResume || this.sounds.needsResume) {
        this.needsAudioResume = false;
        this.sounds.resume();
      }
    };
    window.addEventListener('pointerdown', resumeAudioOnGesture, { signal, capture: true, passive: true });
    window.addEventListener('touchend', resumeAudioOnGesture, { signal, capture: true, passive: true });
    window.addEventListener('keydown', resumeAudioOnGesture, { signal, capture: true, passive: true });

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.lastTime = 0;
      this.renderer.setAnimationLoop(null);
      if (this.state === 'playing' && !this.debugRun) this.pause();
    }, { signal });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.lastTime = 0;
      this.resize(true);
      this.renderer.shadowMap.needsUpdate = true;
      if (this.session) {
        this.session.applyTo(this.camera);
        this.renderer.render(this.scene, this.camera);
      }
      this.renderer.setAnimationLoop((t) => this.frame(t));
    }, { signal });

    canvas.addEventListener('click', () => {
      if (this.state === 'playing' && !this.input.touchMode) this.input.lock();
    }, { signal });
    document.addEventListener('pointerlockchange', () => {
      // Esc в браузере сначала отпускает мышь — считаем это паузой.
      if (!this.input.locked && this.state === 'playing' && !this.input.touchMode) {
        this.lockLostAt = performance.now();
        this.pause();
      }
    }, { signal });
    window.addEventListener('keydown', (e) => this.onKey(e), { signal });
    window.addEventListener('blur', () => {
      if (this.state === 'playing' && !this.debugRun) this.pause();
    }, { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.needsAudioResume = true;
        if (this.state === 'playing' && !this.debugRun) this.pause();
      } else {
        this.needsAudioResume = true;
        this.sounds?.resume();
      }
    }, { signal });
    window.addEventListener('resize', () => this.resize(), { signal });
    window.addEventListener('orientationchange', () => this.resize(), { signal });
    window.visualViewport?.addEventListener('resize', () => this.resize(), { signal });
    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    this.resize(true);

    const start = debug.maze ? entries.find((e) => e.id === debug.maze)?.maze : undefined;
    if (start) {
      this.startMaze(start, false, debug.factor);
    } else {
      this.menu.show();
      // Прогреваем процедурные текстуры в фоне, не задерживая первый показ главного меню.
      this.scheduleResourcePrewarm();
    }
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  dispose(): void {
    this.loadToken++;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver?.disconnect();
    this.controller.abort();
    this.clearSession();
    this.input.dispose();
    this.menu.dispose();
    this.resources?.dispose();
    this.sounds?.dispose();
    this.renderer.dispose();
  }

  private get debugRun(): boolean { return this.debug.maze !== undefined; }

  private ensureResources(): SharedResources {
    this.resources ??= new SharedResources(this.renderer, this.graphics.anisotropy);
    return this.resources;
  }

  private resolveGraphicsProfile(mobile: boolean): GraphicsProfile {
    return computeGraphicsProfile({
      mobile,
      devicePixelRatio: window.devicePixelRatio,
      maxTextureSize: this.renderer.capabilities.maxTextureSize,
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });
  }

  private applyGraphicsProfile(mobile: boolean): void {
    this.graphics = this.resolveGraphicsProfile(mobile);
    this.renderer.setPixelRatio(this.graphics.pixelRatio);
    this.resources?.setAnisotropy(this.graphics.anisotropy);
  }

  private scheduleResourcePrewarm(): void {
    const prewarm = () => {
      if (!this.controller.signal.aborted && !this.resources) this.ensureResources();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(prewarm, { timeout: 1500 });
    else setTimeout(prewarm, 120);
  }

  private applyTouchMode(touch: boolean): void {
    this.root.classList.toggle('touch-mode', touch);
    this.hud.setTouchMode(touch);
    this.applyGraphicsProfile(touch);
  }

  private resize(force = false): void {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || this.root.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || this.root.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    if (!force && w === this.viewportW && h === this.viewportH && dpr === this.viewportDpr) return;
    this.viewportW = w;
    this.viewportH = h;
    this.viewportDpr = dpr;
    this.applyGraphicsProfile(this.input.touchMode);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = computeCameraFov(aspect, FIELD_OF_VIEW);
    this.camera.updateProjectionMatrix();
  }

  private onKey(e: KeyboardEvent): void {
    if (this.state === 'playing' && this.session?.handleDoorKey(e)) return;
    if (e.code === 'KeyV' && this.state === 'playing' && !e.repeat) {
      this.hud.toggleWhiskers();
      return;
    }
    if (e.code !== 'Escape') return;
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused' && performance.now() - this.lockLostAt > 300) this.resume();
    else if (this.state === 'won') this.toMenu();
  }

  // --- состояния -------------------------------------------------------------------
  private startMaze(maze: Maze, userGesture: boolean, factor?: TrainingFactor): void {
    const token = ++this.loadToken;
    this.clearSession();
    this.menu.hide();
    this.overlay.hide();
    this.hud.hide();
    this.input.setTouchActive(false);
    this.state = 'loading';
    this.loading.classList.remove('hidden');

    if (userGesture) {
      // Звук и захват мыши браузер разрешает только синхронно в ответ на действие пользователя.
      this.sounds ??= new Sounds();
      this.sounds.resume();
      this.input.lock();
    }

    const mount = () => {
      if (token !== this.loadToken || this.controller.signal.aborted) return;
      const session = new GameSession(maze, this.ensureResources(), this.sounds, {
        at: this.debug.at,
        autowalk: this.debug.autowalk,
        speed: this.debug.speed,
        seed: this.debug.seed,
        deterministic: this.debugRun,
        factor,
        graphics: this.graphics,
      });
      this.session = session;
      this.scene.add(session.world.group);
      this.state = 'playing';
      this.loading.classList.add('hidden');
      this.input.setTouchActive(true);
      this.hud.show(factor ? `${maze.name} · ×${factor}` : maze.name);
      this.renderer.domElement.focus();
    };

    if (userGesture) {
      // Отдаём браузеру один цикл отрисовки, чтобы плашка «Подготовка стенда…» реально показалась.
      requestAnimationFrame(() => setTimeout(mount, 0));
    } else {
      mount();
    }
  }

  private pause(): void {
    if (!this.session) return;
    this.state = 'paused';
    this.needsAudioResume = true;
    this.input.unlock();
    this.input.setTouchActive(false);
    this.input.clear();
    this.hud.hideHints();
    const { maze, factor, elapsed } = this.session;
    const tag = factor ? ` · таблица ×${factor}` : '';
    this.overlay.show('Пауза', [`${maze.name}${tag} · ${formatTime(elapsed)}`], [
      ['Продолжить', () => this.resume()],
      [`Усы на экране: ${this.hud.whiskersEnabled ? 'вкл' : 'выкл'}`, () => {
        this.hud.toggleWhiskers();
        this.pause();
      }],
      ['Начать заново', () => this.startMaze(maze, true, factor)],
      ['В меню', () => this.toMenu()],
    ]);
  }

  private resume(): void {
    this.overlay.hide();
    this.state = 'playing';
    this.needsAudioResume = false;
    this.sounds?.resume();
    this.input.setTouchActive(!this.session?.isRidingTube);
    this.input.lock();
    this.renderer.domElement.focus();
  }

  private win(): void {
    if (!this.session) return;
    this.state = 'won';
    this.input.unlock();
    this.input.setTouchActive(false);
    this.input.clear();
    this.hud.hideHints();
    const { maze, factor, elapsed } = this.session;
    const walked = this.session.walkedDistanceMeters();
    const shortest = this.session.shortestDistanceMeters();
    const tag = factor ? ` · таблица ×${factor}` : '';
    this.overlay.show('Испытание пройдено!', [
      `Шлюз открыт — сыр твой! Время: ${formatTime(elapsed)}${tag}`,
      `Пройдено: ${walked.toFixed(1)} м (кратчайший путь ≈ ${shortest.toFixed(1)} м)`,
    ], [
      ['Пройти ещё раз', () => this.startMaze(maze, true, factor)],
      ['Выбрать другой стенд', () => this.toMenu()],
    ]);
    if (this.session.autopilot) {
      const result = `Победа: пройдено ${walked.toFixed(1)} м, время ${this.session.elapsed.toFixed(1)} с`;
      console.log(result);
      document.title = result;
      document.body.dataset.result = result;
    }
  }

  private toMenu(): void {
    this.loadToken++;
    this.clearSession();
    this.loading.classList.add('hidden');
    this.overlay.hide();
    this.hud.hide();
    this.input.unlock();
    this.input.setTouchActive(false);
    this.state = 'menu';
    this.menu.show();
  }

  private clearSession(): void {
    this.session?.dispose();
    this.session = undefined;
  }

  // --- цикл ------------------------------------------------------------------------
  private frame(timeMs: number): void {
    if (this.contextLost) return;
    // На iOS (особенно в standalone WebApp) верстка после поворота экрана может
    // дообновиться позже события resize — сверяем фактический размер canvas перед кадром.
    this.resize();
    const dt = this.lastTime ? Math.min((timeMs - this.lastTime) / 1000, 0.1) : 0;
    this.lastTime = timeMs;
    if (!this.session) return;

    if (this.state === 'playing') {
      const won = this.session.step(dt, this.input);
      if (won) {
        this.win();
      } else {
        const riding = this.session.isRidingTube;
        this.input.setTouchActive(!riding);
        this.hud.updateDoor(this.session.hudDoor);
        this.hud.update(
          this.session.elapsed,
          this.input.locked,
          timeMs / 1000,
          riding ? (timeMs / 1000) * 18 : this.session.player.scurryPhase,
          riding ? 1.2 : this.session.player.scurryAmount,
        );
      }
    }
    this.session.applyTo(this.camera);
    this.renderer.render(this.scene, this.camera);
  }
}
