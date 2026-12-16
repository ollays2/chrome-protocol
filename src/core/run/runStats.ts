// Statistiques d'une run (écran de fin, statistiques globales).

export interface RunStats {
  time: number;
  kills: number;
  elitesKilled: number;
  bossesKilled: number;
  damageDealt: number;
  damageTaken: number;
  roomsCleared: number;
  /** Dégâts par source (id d'arme ou de compétence). */
  damageBySource: Record<string, number>;
  /** Ennemis tués par type (codex). */
  killsByEnemy: Record<string, number>;
  creditsEarned: number;
  deathCause?: string;
}

export function createRunStats(): RunStats {
  return { time: 0, kills: 0, elitesKilled: 0, bossesKilled: 0, damageDealt: 0, damageTaken: 0, roomsCleared: 0, damageBySource: {}, killsByEnemy: {}, creditsEarned: 0 };
}

/** Source ayant infligé le plus de dégâts (hors sources internes). */
export function mostUsedSource(stats: RunStats): string | null {
  let best: string | null = null;
  let bestV = 0;
  for (const [k, v] of Object.entries(stats.damageBySource)) {
    if (k === 'self' || k === 'env' || k === 'hack') continue;
    if (v > bestV) {
      bestV = v;
      best = k;
    }
  }
  return best;
}
