import './ui/styles.css';

import { App } from './app.ts';
import { parseTrainingFactor } from './core/hints.ts';
import { builtinMazes } from './mazes.ts';

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const seed = seedParam !== null && seedParam !== '' && Number.isFinite(Number(seedParam)) ? Number(seedParam) : undefined;

new App(document.getElementById('app')!, builtinMazes(), {
  maze: params.get('maze') ?? undefined,
  at: params.get('at')?.split(',').map(Number),
  autowalk: params.has('autowalk'),
  speed: Math.max(1, Number(params.get('speed') ?? 1)),
  seed,
  factor: parseTrainingFactor(params.get('factor')),
});
