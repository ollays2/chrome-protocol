// Types partagés par la logique de jeu et les données.

export const DAMAGE_TYPES = ['kinetic', 'plasma', 'emp', 'thermal', 'cryo', 'nanites'] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];

/** Résistances : positif = résiste, négatif = faiblesse. Bornées à [-1 ; 0,9]. */
export type Resistances = Partial<Record<DamageType, number>>;

export const RARITIES = ['standard', 'advanced', 'rare', 'epic', 'legendary', 'prototype'] as const;
export type Rarity = (typeof RARITIES)[number];

/** Statistiques du joueur (valeurs finales après agrégation). */
export interface PlayerStats {
  maxHp: number;
  maxShield: number;
  armor: number;
  /** Bonus de dégâts additif (0,25 = +25 %). */
  damagePct: number;
  /** Bonus de cadence additif. */
  fireRatePct: number;
  /** Chance de critique (0..1). */
  critChance: number;
  /** Multiplicateur des critiques (1,5 = +50 %). */
  critDamage: number;
  speed: number;
  maxEnergy: number;
  energyRegen: number;
  luck: number;
  shieldRegenDelay: number;
  shieldRegenRate: number;
  dashCooldown: number;
  dashCharges: number;
  /** Bonus de dégâts par type (additif au damagePct pour ce type). */
  typeDamagePct: Partial<Record<DamageType, number>>;
  /** Chance bonus d'appliquer un statut (additive). */
  statusChance: number;
  lifeSteal: number;
  reloadPct: number;
  healingPct: number;
  /** Réduction du temps de recharge des compétences (0,2 = −20 %). */
  skillCooldownPct: number;
  /** Bonus de durée des compétences. */
  skillDurationPct: number;
  /** Bonus de dégâts des alliés (drones, tourelle). */
  allyDamagePct: number;
}

export type NumericStat = Exclude<keyof PlayerStats, 'typeDamagePct'>;

/** Modificateur de statistique. `add` est additif, `mult` multiplie le résultat final. */
export interface StatModifier {
  stat: NumericStat | `typeDamage.${DamageType}`;
  add?: number;
  mult?: number;
}
