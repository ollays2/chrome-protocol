// Statistiques effectives d'une arme : définition × rareté × niveau × affixes.
import type { WeaponDef } from '../defs';
import type { DamageType } from '../types';
import { AFFIXES_BY_ID } from '../../data/affixes';
import { RARITY_DEFS } from '../../data/rarities';
import { UPGRADE_DAMAGE_PER_LEVEL } from '../combat/damage';
import { TIER_DAMAGE_BONUS, type WeaponItem } from './items';

export interface WeaponStats {
  defId: string;
  type: DamageType;
  /** Dégâts de base par coup (rareté et niveau inclus, avant bonus du joueur). */
  damage: number;
  fireRate: number;
  magazine: number;
  reloadTime: number;
  projectileSpeed: number;
  spread: number;
  pellets: number;
  pierce: number;
  ricochet: number;
  /** Projectiles supplémentaires (affixe tir multiple). */
  multishot: number;
  range: number;
  statusChance: number;
  /** Bonus propres à l'arme, ajoutés à ceux du joueur. */
  damagePct: number;
  critChance: number;
  critDamage: number;
  lifeSteal: number;
  /** Bonus de dégâts contre les cibles sous 30 % de PV. */
  execute: number;
  special?: string;
}

export function computeWeaponStats(def: WeaponDef, item: WeaponItem): WeaponStats {
  const rarity = RARITY_DEFS[item.rarity];
  const s: WeaponStats = {
    defId: def.id,
    type: def.type,
    damage: def.damage * rarity.damageMult * (1 + UPGRADE_DAMAGE_PER_LEVEL * item.level) * (1 + TIER_DAMAGE_BONUS * ((item.tier ?? 1) - 1)),
    fireRate: def.fireRate,
    magazine: def.magazine,
    reloadTime: def.reloadTime,
    projectileSpeed: def.projectileSpeed ?? 800,
    spread: def.spread ?? 0,
    pellets: def.pellets ?? 1,
    pierce: def.pierce ?? 0,
    ricochet: 0,
    multishot: 0,
    range: def.range ?? 1000,
    statusChance: def.statusChance,
    damagePct: 0,
    critChance: 0,
    critDamage: 0,
    lifeSteal: 0,
    execute: 0,
    special: item.special,
  };
  let magPct = 0;
  let reloadPct = 0;
  let speedPct = 0;
  for (const roll of item.affixes) {
    const a = AFFIXES_BY_ID[roll.id];
    if (!a || a.kind !== 'weapon') continue;
    switch (a.effect) {
      case 'damagePct': s.damagePct += roll.value; break;
      case 'fireRatePct': s.fireRate *= 1 + roll.value; break;
      case 'critChance': s.critChance += roll.value; break;
      case 'critDamage': s.critDamage += roll.value; break;
      case 'ricochet': s.ricochet += roll.value; break;
      case 'multishot': s.multishot += roll.value; break;
      case 'lifeSteal': s.lifeSteal += roll.value; break;
      case 'statusChance': s.statusChance += roll.value; break;
      case 'pierce': s.pierce += roll.value; break;
      case 'projectileSpeedPct': speedPct += roll.value; break;
      case 'magazinePct': magPct += roll.value; break;
      case 'reloadPct': reloadPct += roll.value; break;
      case 'execute': s.execute += roll.value; break;
    }
  }
  // Effets uniques qui modifient les statistiques
  switch (item.special) {
    case 'sunfire': s.statusChance = 1; s.ricochet += 1; break;
    case 'hailstorm': s.pellets += 4; s.pierce += 1; break;
    case 'feedback': s.ricochet += 1; s.statusChance += 0.2; break;
    case 'napalm': s.range *= 1.5; s.multishot += 1; break;
    case 'plague': s.pierce += 2; s.statusChance = 1; break;
  }
  if (s.multishot > 0 && item.special !== 'napalm') s.damage *= Math.pow(0.85, s.multishot);
  if (s.magazine > 0) s.magazine = Math.round(s.magazine * (1 + magPct));
  s.reloadTime *= Math.max(0.2, 1 - reloadPct);
  s.projectileSpeed *= 1 + speedPct;
  s.statusChance = Math.min(1, s.statusChance);
  return s;
}

/** DPS théorique (sans critique ni résistances) : sert à la comparaison d'objets. */
export function theoreticalDps(s: WeaponStats): number {
  const perShot = s.damage * s.pellets * (1 + s.multishot) * (1 + s.damagePct);
  if (s.magazine <= 0) return perShot * s.fireRate;
  const cycle = s.magazine / s.fireRate + s.reloadTime;
  return (perShot * s.magazine) / cycle;
}
