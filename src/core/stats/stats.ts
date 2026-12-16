// Agrégation des statistiques : base + modificateurs (méta, équipement, implants, synergies).
import type { DamageType, PlayerStats, StatModifier } from '../types';

export const BASE_PLAYER_STATS: PlayerStats = {
  maxHp: 100,
  maxShield: 50,
  armor: 0,
  damagePct: 0,
  fireRatePct: 0,
  critChance: 0.05,
  critDamage: 1.5,
  speed: 220,
  maxEnergy: 100,
  energyRegen: 5,
  luck: 0,
  shieldRegenDelay: 3,
  shieldRegenRate: 20,
  dashCooldown: 0.9,
  dashCharges: 1,
  typeDamagePct: {},
  statusChance: 0,
  lifeSteal: 0,
  reloadPct: 0,
  healingPct: 0,
  skillCooldownPct: 0,
  skillDurationPct: 0,
  allyDamagePct: 0,
};

/** Bornes de sécurité appliquées après agrégation. */
const CLAMPS: Partial<Record<keyof PlayerStats, [number, number]>> = {
  critChance: [0, 1],
  maxHp: [1, Infinity],
  speed: [60, 600],
  dashCooldown: [0.2, 5],
  shieldRegenDelay: [0.5, 10],
  fireRatePct: [-0.8, 5],
  reloadPct: [-0.5, 0.8],
  lifeSteal: [0, 0.2],
  skillCooldownPct: [0, 0.6],
};

export function cloneStats(s: PlayerStats): PlayerStats {
  return { ...s, typeDamagePct: { ...s.typeDamagePct } };
}

/**
 * Applique une liste de modificateurs : on additionne tous les `add`, puis
 * on multiplie par le produit des `mult`. L'ordre des modificateurs n'a pas d'importance.
 */
export function computeStats(base: PlayerStats, mods: readonly StatModifier[]): PlayerStats {
  const out = cloneStats(base);
  const mults = new Map<string, number>();
  for (const m of mods) {
    if (m.stat.startsWith('typeDamage.')) {
      const t = m.stat.slice('typeDamage.'.length) as DamageType;
      out.typeDamagePct[t] = (out.typeDamagePct[t] ?? 0) + (m.add ?? 0);
      continue;
    }
    const key = m.stat as keyof PlayerStats;
    if (m.add) (out[key] as number) += m.add;
    if (m.mult !== undefined) mults.set(key, (mults.get(key) ?? 1) * m.mult);
  }
  for (const [key, mult] of mults) (out[key as keyof PlayerStats] as number) *= mult;
  for (const [key, [lo, hi]] of Object.entries(CLAMPS) as [keyof PlayerStats, [number, number]][]) {
    out[key] = Math.min(hi, Math.max(lo, out[key] as number)) as never;
  }
  out.dashCharges = Math.max(1, Math.round(out.dashCharges));
  return out;
}

/** Réduction des dégâts subis par le joueur grâce à l'armure (rendement décroissant). */
export function armorReduction(armor: number): number {
  const a = Math.max(0, armor);
  return a / (a + 100);
}

/** Facteur de chance à rendement décroissant, dans [0 ; 1[. */
export function luckFactor(luck: number): number {
  const l = Math.max(0, luck);
  return l / (l + 100);
}
