// Statistiques finales du joueur pour une run : base + méta + protocole + armure + implants.
import type { PlayerStats, StatModifier } from '../types';
import { BASE_PLAYER_STATS, computeStats } from '../stats/stats';
import type { ArmorItem } from '../loot/items';
import { AFFIXES_BY_ID } from '../../data/affixes';

/** Modificateurs apportés par l'armure de combat équipée. */
export function armorModifiers(armor: ArmorItem | null): StatModifier[] {
  if (!armor) return [];
  const mods: StatModifier[] = [{ stat: 'armor', add: armor.armor * (1 + 0.08 * armor.level) }];
  for (const roll of armor.affixes) {
    const a = AFFIXES_BY_ID[roll.id];
    if (!a || a.kind !== 'armor') continue;
    switch (a.effect) {
      case 'maxHp': mods.push({ stat: 'maxHp', add: roll.value }); break;
      case 'maxShield': mods.push({ stat: 'maxShield', add: roll.value }); break;
      case 'armor': mods.push({ stat: 'armor', add: roll.value }); break;
      case 'speedPct': mods.push({ stat: 'speed', mult: 1 + roll.value }); break;
      case 'shieldRegenDelay': mods.push({ stat: 'shieldRegenDelay', add: -roll.value }); break;
      case 'energyRegen': mods.push({ stat: 'energyRegen', add: roll.value }); break;
      case 'luck': mods.push({ stat: 'luck', add: roll.value }); break;
      case 'dashCooldown': mods.push({ stat: 'dashCooldown', add: -roll.value }); break;
    }
  }
  return mods;
}

export function computePlayerStats(groups: { meta?: StatModifier[]; protocol?: StatModifier[]; armor?: ArmorItem | null; implants?: StatModifier[]; other?: StatModifier[] }): PlayerStats {
  const mods: StatModifier[] = [
    ...(groups.meta ?? []),
    ...(groups.protocol ?? []),
    ...armorModifiers(groups.armor ?? null),
    ...(groups.implants ?? []),
    ...(groups.other ?? []),
  ];
  return computeStats(BASE_PLAYER_STATS, mods);
}
