// Клавиатура и мышь. Клавиши — по event.code (физическое место клавиши), поэтому WASD
// работает и в русской раскладке. Обзор мышью — через Pointer Lock (захват указателя).

export class Input {
  private readonly down = new Set<string>();
  private readonly controller = new AbortController();
  private dx = 0;
  private dy = 0;
  private readonly element: HTMLElement;

  constructor(element: HTMLElement) {
    this.element = element;
    const { signal } = this.controller;
    window.addEventListener('keydown', (e) => {
      this.down.add(e.code);
      // стрелки и пробел не должны прокручивать страницу
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    }, { signal });
    window.addEventListener('keyup', (e) => this.down.delete(e.code), { signal });
    window.addEventListener('blur', () => this.down.clear(), { signal });
    document.addEventListener('mousemove', (e) => {
      if (this.locked) {
        this.dx += e.movementX;
        this.dy += e.movementY;
      }
    }, { signal });
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  /** Накопленное с прошлого кадра движение мыши (только когда указатель захвачен). */
  takeMouseDelta(): { x: number; y: number } {
    const d = { x: this.dx, y: this.dy };
    this.dx = this.dy = 0;
    return d;
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  lock(): void {
    if (this.locked) return;
    // Браузер может отказать (например, сразу после выхода по Esc) — тогда просто играем без мыши.
    try {
      const result = this.element.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => {});
    } catch {
      /* без захвата мыши можно играть стрелками */
    }
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  clear(): void {
    this.down.clear();
    this.dx = this.dy = 0;
  }

  dispose(): void {
    this.unlock();
    this.clear();
    this.controller.abort();
  }
}
