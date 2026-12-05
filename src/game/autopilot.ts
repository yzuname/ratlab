// Отладочная автопрогулка: идёт кратчайшим путём к выходу (проверка столкновений и победы).

import type { Maze } from '../core/maze.ts';
import { shortestPath } from '../core/pathfinding.ts';
import type { Controls, Player } from './player.ts';
import { tileCenter } from './world/coords.ts';

export class AutoPilot {
  private readonly waypoints: { x: number; z: number }[];
  private next = 1;

  constructor(maze: Maze) {
    const path = shortestPath(maze);
    if (!path || path.length < 2) throw new Error('Автопилот: не найден путь до выхода');
    const last = path[path.length - 1];
    const before = path[path.length - 2];
    // Две клетки наружу за аркой выхода, чтобы гарантированно выйти за границы схемы.
    path.push({
      col: last.col + 2 * (last.col - before.col),
      row: last.row + 2 * (last.row - before.row),
    });
    this.waypoints = path.map(tileCenter);
  }

  steer(p: Player): Controls {
    const t = this.waypoints[this.next];
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    if (Math.hypot(dx, dz) < 0.25 && this.next < this.waypoints.length - 1) this.next++;
    p.yaw = (Math.atan2(dx, -dz) * 180) / Math.PI;
    return { forward: 1, side: 0, turn: 0, run: true };
  }
}
