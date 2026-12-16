// Génération des vagues d'ennemis selon un budget de points (déterministe).
import { ENEMIES_BY_ID } from '../../data/enemies';
import { ELITE_MODIFIERS } from '../../data/eliteModifiers';
import type { SectorDef } from '../../data/sectors';
import type { Rng } from '../rng';

export interface SpawnSpec {
  enemyId: string;
  count: number;
  elite?: string[];
}

export type Wave = SpawnSpec[];

export interface WaveOptions {
  /** Nombre de vagues (défaut 2 ou 3). */
  waves?: number;
  /** Salle d'élite : une élite garantie dans la dernière vague. */
  elite?: boolean;
  /** Multiplicateur de budget (niveaux d'alerte, debug). */
  budgetMult?: number;
  /** Indice de profondeur dans le secteur (0..1) : les salles avancées sont plus denses. */
  depth?: number;
  extraEliteMods?: number;
}

export function rollEliteMods(rng: Rng, count: number): string[] {
  return rng.sample(ELITE_MODIFIERS.map((m) => m.id), Math.min(count, ELITE_MODIFIERS.length));
}

export function generateWaves(sector: SectorDef, rng: Rng, opts: WaveOptions = {}): Wave[] {
  const nWaves = opts.waves ?? (rng.chance(0.5) ? 2 : 3);
  const depth = opts.depth ?? 0.5;
  const pool = Object.entries(sector.enemyWeights).filter(([id]) => ENEMIES_BY_ID[id]);
  const waves: Wave[] = [];
  for (let w = 0; w < nWaves; w++) {
    const [lo, hi] = sector.waveBudget;
    let budget = Math.round(rng.range(lo, hi) * (0.85 + depth * 0.3) * (opts.budgetMult ?? 1) * (nWaves === 3 ? 0.85 : 1));
    const wave: Wave = [];
    let guard = 0;
    while (budget > 0 && guard++ < 40) {
      const affordable = pool.filter(([id]) => {
        const def = ENEMIES_BY_ID[id];
        const groupCost = def.groupSize ? def.cost : def.cost;
        return groupCost <= budget;
      });
      if (affordable.length === 0) break;
      const [id] = rng.weighted(affordable, ([, wgt]) => wgt);
      const def = ENEMIES_BY_ID[id];
      const count = def.groupSize ? rng.int(def.groupSize[0], def.groupSize[1]) : 1;
      budget -= def.cost;
      const existing = wave.find((s) => s.enemyId === id && !s.elite);
      if (existing && !def.groupSize) existing.count += count;
      else wave.push({ enemyId: id, count });
    }
    waves.push(wave);
  }
  if (opts.elite) {
    // L'élite est choisie parmi les ennemis « individuels » du secteur
    const candidates = pool.filter(([id]) => !ENEMIES_BY_ID[id].groupSize);
    const [id] = rng.weighted(candidates, ([, wgt]) => wgt);
    const mods = rollEliteMods(rng, sector.eliteMods + (opts.extraEliteMods ?? 0));
    waves[waves.length - 1].push({ enemyId: id, count: 1, elite: mods });
  }
  return waves;
}
