// Affixes aléatoires. `min`/`max` = bornes de la valeur ; la rareté décale le tirage vers `max`.
import type { Rarity } from '../core/types';

export type WeaponAffixEffect =
  | 'damagePct' | 'fireRatePct' | 'critChance' | 'critDamage' | 'ricochet' | 'multishot'
  | 'lifeSteal' | 'statusChance' | 'pierce' | 'projectileSpeedPct' | 'magazinePct' | 'reloadPct' | 'execute';

export type ArmorAffixEffect =
  | 'maxHp' | 'maxShield' | 'armor' | 'speedPct' | 'shieldRegenDelay' | 'energyRegen' | 'luck' | 'dashCooldown';

export interface AffixDef {
  id: string;
  kind: 'weapon' | 'armor';
  effect: WeaponAffixEffect | ArmorAffixEffect;
  min: number;
  max: number;
  /** Arrondi : 'pct' (centièmes), 'int' ou 'tenth'. */
  round: 'pct' | 'int' | 'tenth';
  weight: number;
  minRarity?: Rarity;
  /** Comportements d'armes incompatibles (ex. pas de ricochet pour la lame). */
  excludeBehaviors?: string[];
  /** Texte affiché, {v} remplacé par la valeur formatée. */
  label: string;
}

const PROJ_ONLY = ['melee', 'chain', 'stream'];

export const AFFIXES: AffixDef[] = [
  { id: 'dmg', kind: 'weapon', effect: 'damagePct', min: 0.08, max: 0.25, round: 'pct', weight: 12, label: '+{v} dégâts' },
  { id: 'rate', kind: 'weapon', effect: 'fireRatePct', min: 0.06, max: 0.2, round: 'pct', weight: 10, label: '+{v} cadence' },
  { id: 'crit', kind: 'weapon', effect: 'critChance', min: 0.03, max: 0.1, round: 'pct', weight: 9, label: '+{v} chance de critique' },
  { id: 'critdmg', kind: 'weapon', effect: 'critDamage', min: 0.15, max: 0.5, round: 'pct', weight: 8, label: '+{v} dégâts critiques' },
  { id: 'ricochet', kind: 'weapon', effect: 'ricochet', min: 1, max: 2, round: 'int', weight: 5, excludeBehaviors: [...PROJ_ONLY, 'grenade', 'drone', 'charge'], label: 'Ricochet ×{v}' },
  { id: 'multishot', kind: 'weapon', effect: 'multishot', min: 1, max: 1, round: 'int', weight: 4, minRarity: 'rare', excludeBehaviors: ['melee', 'chain', 'stream', 'drone'], label: '+{v} projectile (−15 % dégâts)' },
  { id: 'leech', kind: 'weapon', effect: 'lifeSteal', min: 0.01, max: 0.03, round: 'pct', weight: 5, label: '{v} vol de vie' },
  { id: 'status', kind: 'weapon', effect: 'statusChance', min: 0.08, max: 0.25, round: 'pct', weight: 8, label: '+{v} chance d\'effet' },
  { id: 'pierce', kind: 'weapon', effect: 'pierce', min: 1, max: 1, round: 'int', weight: 5, excludeBehaviors: [...PROJ_ONLY, 'grenade', 'charge'], label: 'Perforation +{v}' },
  { id: 'velocity', kind: 'weapon', effect: 'projectileSpeedPct', min: 0.2, max: 0.4, round: 'pct', weight: 4, excludeBehaviors: PROJ_ONLY, label: '+{v} vitesse des projectiles' },
  { id: 'mag', kind: 'weapon', effect: 'magazinePct', min: 0.2, max: 0.5, round: 'pct', weight: 6, excludeBehaviors: ['melee', 'chain', 'drone'], label: '+{v} chargeur' },
  { id: 'reload', kind: 'weapon', effect: 'reloadPct', min: 0.1, max: 0.3, round: 'pct', weight: 6, excludeBehaviors: ['melee', 'chain', 'drone'], label: '−{v} temps de recharge' },
  { id: 'execute', kind: 'weapon', effect: 'execute', min: 0.5, max: 0.5, round: 'pct', weight: 3, minRarity: 'rare', label: '+{v} dégâts sous 30 % de PV' },

  { id: 'a_hp', kind: 'armor', effect: 'maxHp', min: 10, max: 35, round: 'int', weight: 10, label: '+{v} PV max' },
  { id: 'a_shield', kind: 'armor', effect: 'maxShield', min: 10, max: 35, round: 'int', weight: 10, label: '+{v} bouclier' },
  { id: 'a_armor', kind: 'armor', effect: 'armor', min: 5, max: 20, round: 'int', weight: 8, label: '+{v} armure' },
  { id: 'a_speed', kind: 'armor', effect: 'speedPct', min: 0.04, max: 0.12, round: 'pct', weight: 7, label: '+{v} vitesse' },
  { id: 'a_regen', kind: 'armor', effect: 'shieldRegenDelay', min: 0.3, max: 1.0, round: 'tenth', weight: 6, label: '−{v} s délai du bouclier' },
  { id: 'a_energy', kind: 'armor', effect: 'energyRegen', min: 1, max: 4, round: 'tenth', weight: 6, label: '+{v} énergie/s' },
  { id: 'a_luck', kind: 'armor', effect: 'luck', min: 5, max: 20, round: 'int', weight: 5, label: '+{v} chance' },
  { id: 'a_dash', kind: 'armor', effect: 'dashCooldown', min: 0.1, max: 0.25, round: 'pct', weight: 4, label: '−{v} s recharge du dash' },
];

export const AFFIXES_BY_ID: Record<string, AffixDef> = Object.fromEntries(AFFIXES.map((a) => [a.id, a]));

/** Formate la valeur d'un affixe pour l'affichage. */
export function formatAffix(def: AffixDef, value: number): string {
  let v: string;
  if (def.round === 'pct' && def.effect !== 'dashCooldown') v = `${Math.round(value * 100)} %`;
  else if (def.round === 'tenth' || def.effect === 'dashCooldown') v = value.toFixed(def.effect === 'dashCooldown' ? 2 : 1).replace('.', ',');
  else v = String(Math.round(value));
  return def.label.replace('{v}', v);
}
