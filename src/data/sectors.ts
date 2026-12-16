// Secteurs de la Spire : ambiance, mise à l'échelle des ennemis, budget des vagues.

export interface SectorDef {
  index: number;
  id: string;
  name: string;
  subtitle: string;
  /** Couleur dominante (grille, murs). */
  color: number;
  accent: number;
  floor: number;
  hpMult: number;
  damageMult: number;
  /** Budget de points par vague. */
  waveBudget: [number, number];
  /** Pondération des ennemis dans ce secteur (id → poids). */
  enemyWeights: Record<string, number>;
  bossId: string;
  /** Noyaux gagnés à la fin du secteur. */
  coresOnClear: number;
  /** Nombre de modificateurs des élites. */
  eliteMods: number;
}

export const SECTORS: SectorDef[] = [
  {
    index: 1, id: 'slums', name: 'Bas-fonds', subtitle: 'Néons cassés, pluie acide, loyers exorbitants.',
    color: 0x00f0ff, accent: 0xff2bd6, floor: 0x070b16, hpMult: 1, damageMult: 1, waveBudget: [7, 10],
    enemyWeights: { security_drone: 5, cyborg_soldier: 4, kamikaze: 3, sniper: 1.5 },
    bossId: 'sentinel', coresOnClear: 10, eliteMods: 1,
  },
  {
    index: 2, id: 'labs', name: 'Laboratoires', subtitle: 'Blouses blanches, éthique optionnelle.',
    color: 0x3dff8a, accent: 0x8a5cff, floor: 0x06110d, hpMult: 1.6, damageMult: 1.3, waveBudget: [10, 14],
    enemyWeights: { security_drone: 3, cyborg_soldier: 4, kamikaze: 2, sniper: 2, nanobot_swarm: 3, hacker: 2, heavy_mech: 0.8 },
    bossId: 'swarm_queen', coresOnClear: 15, eliteMods: 1,
  },
  {
    index: 3, id: 'factory', name: 'Usine de drones', subtitle: 'Chaîne de montage. Vous êtes sur la chaîne.',
    color: 0xff8a1f, accent: 0xffe14d, floor: 0x120b05, hpMult: 2.4, damageMult: 1.6, waveBudget: [13, 18],
    enemyWeights: { security_drone: 5, cyborg_soldier: 3, kamikaze: 4, sniper: 2, nanobot_swarm: 2, hacker: 2, heavy_mech: 1.5 },
    bossId: 'spectre', coresOnClear: 20, eliteMods: 2,
  },
  {
    index: 4, id: 'core', name: 'Cœur d\'HELIX', subtitle: 'Ici, même l\'air est propriétaire.',
    color: 0xff2bd6, accent: 0x00f0ff, floor: 0x10050f, hpMult: 3.4, damageMult: 2.0, waveBudget: [16, 22],
    enemyWeights: { security_drone: 4, cyborg_soldier: 3, kamikaze: 3, sniper: 3, nanobot_swarm: 3, hacker: 3, heavy_mech: 2 },
    bossId: 'helix', coresOnClear: 30, eliteMods: 2,
  },
];

export function getSector(index: number): SectorDef {
  return SECTORS[Math.max(0, Math.min(SECTORS.length - 1, index - 1))];
}
