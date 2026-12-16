// Génération du loot : rareté selon la chance, affixes, effets uniques (logique pure).
import type { Rng } from '../rng';
import { RARITIES, type Rarity } from '../types';
import { RARITY_DEFS, SECTOR_LUCK_BONUS } from '../../data/rarities';
import { AFFIXES, AFFIXES_BY_ID, type AffixDef } from '../../data/affixes';
import { SPECIALS } from '../../data/specials';
import { WEAPONS_BY_ID } from '../../data/weapons';
import { ARMORS_BY_ID, ARMOR_PER_TIER } from '../../data/armors';
import { luckFactor } from '../stats/stats';
import type { AffixRoll, ArmorItem, Item, WeaponItem } from './items';

/** Poids de tirage de chaque rareté pour une chance donnée. */
export function rarityWeights(luck: number): Record<Rarity, number> {
  const lf = luckFactor(luck);
  const out = {} as Record<Rarity, number>;
  for (const r of RARITIES) {
    const d = RARITY_DEFS[r];
    out[r] = Math.max(0, d.weight * (1 + lf * d.luckScale));
  }
  return out;
}

/** Probabilités normalisées (somme = 1). */
export function rarityProbabilities(luck: number): Record<Rarity, number> {
  const w = rarityWeights(luck);
  const total = RARITIES.reduce((s, r) => s + w[r], 0);
  const out = {} as Record<Rarity, number>;
  for (const r of RARITIES) out[r] = w[r] / total;
  return out;
}

export function rarityIndex(r: Rarity): number {
  return RARITIES.indexOf(r);
}

/** Tire une rareté ; `minRarity` relève le plancher (élites, coffres). */
export function rollRarity(rng: Rng, luck: number, minRarity: Rarity = 'standard'): Rarity {
  const w = rarityWeights(luck);
  const min = rarityIndex(minRarity);
  const pool = RARITIES.filter((_, i) => i >= min);
  return pool[rng.weightedIndex(pool.map((r) => w[r]))];
}

/** Chance effective pour un secteur. */
export function effectiveLuck(luck: number, sector: number): number {
  return luck + SECTOR_LUCK_BONUS * (sector - 1);
}

function roundAffix(def: AffixDef, v: number): number {
  if (def.round === 'int') return Math.round(v);
  if (def.round === 'tenth') return Math.round(v * 10) / 10;
  return Math.round(v * 100) / 100;
}

/** Valeur d'un affixe : la rareté décale le tirage vers le maximum. */
export function rollAffixValue(def: AffixDef, rarity: Rarity, rng: Rng): number {
  const tier = RARITY_DEFS[rarity].affixTier;
  const t = Math.min(1, tier + rng.next() * 0.4);
  return roundAffix(def, def.min + (def.max - def.min) * t);
}

/** Affixes autorisés pour un objet. */
export function eligibleAffixes(kind: 'weapon' | 'armor', rarity: Rarity, behavior?: string): AffixDef[] {
  const ri = rarityIndex(rarity);
  return AFFIXES.filter(
    (a) => a.kind === kind && (!a.minRarity || ri >= rarityIndex(a.minRarity)) && !(behavior && a.excludeBehaviors?.includes(behavior)),
  );
}

/** Tire `count` affixes distincts (jamais deux fois le même). */
export function rollAffixes(rng: Rng, kind: 'weapon' | 'armor', rarity: Rarity, count: number, behavior?: string, exclude: string[] = []): AffixRoll[] {
  const pool = eligibleAffixes(kind, rarity, behavior).filter((a) => !exclude.includes(a.id));
  const out: AffixRoll[] = [];
  const available = pool.slice();
  for (let i = 0; i < count && available.length > 0; i++) {
    const idx = rng.weightedIndex(available.map((a) => a.weight));
    const def = available.splice(idx, 1)[0];
    out.push({ id: def.id, value: rollAffixValue(def, rarity, rng) });
  }
  return out;
}

/** Relance l'affixe d'index donné (atelier) : remplace par un affixe différent des autres. */
export function rerollAffix(item: Item, index: number, rng: Rng): Item {
  const behavior = item.kind === 'weapon' ? WEAPONS_BY_ID[item.defId]?.behavior : undefined;
  const others = item.affixes.filter((_, i) => i !== index).map((a) => a.id);
  const [roll] = rollAffixes(rng, item.kind, item.rarity, 1, behavior, others);
  if (!roll) return item;
  const affixes = item.affixes.slice();
  affixes[index] = roll;
  return { ...item, affixes, rerolls: item.rerolls + 1 } as Item;
}

/** Identifiant déterministe tiré du flux RNG (même seed → mêmes identifiants). */
function uid(rng: Rng, prefix: string): string {
  return `${prefix}-${Math.floor(rng.next() * 2 ** 32).toString(36)}${Math.floor(rng.next() * 2 ** 32).toString(36)}`;
}

export interface LootContext {
  luck: number;
  sector: number;
  /** Armes autorisées (débloquées). */
  weaponPool: string[];
  armorPool?: string[];
  minRarity?: Rarity;
}

export function rollWeapon(rng: Rng, ctx: LootContext, defId?: string, forcedRarity?: Rarity): WeaponItem {
  const id = defId ?? rng.pick(ctx.weaponPool);
  const def = WEAPONS_BY_ID[id];
  const rarity = forcedRarity ?? rollRarity(rng, effectiveLuck(ctx.luck, ctx.sector), ctx.minRarity);
  const rd = RARITY_DEFS[rarity];
  const item: WeaponItem = {
    uid: uid(rng, 'w'),
    kind: 'weapon',
    defId: id,
    rarity,
    level: 0,
    tier: ctx.sector,
    affixes: rollAffixes(rng, 'weapon', rarity, rd.affixCount, def.behavior),
    rerolls: 0,
  };
  if (rarity === 'legendary') item.special = SPECIALS.find((s) => s.kind === 'legendary' && s.weaponId === id)?.id;
  if (rarity === 'prototype') {
    const protos = SPECIALS.filter((s) => s.kind === 'prototype' && !(s.id === 'phase' && ['melee', 'chain', 'stream', 'charge'].includes(def.behavior)));
    item.special = rng.pick(protos).id;
  }
  return item;
}

export function rollArmor(rng: Rng, ctx: LootContext, defId?: string, forcedRarity?: Rarity): ArmorItem {
  const pool = ctx.armorPool ?? Object.keys(ARMORS_BY_ID);
  const id = defId ?? rng.pick(pool);
  const def = ARMORS_BY_ID[id];
  const rarity = forcedRarity ?? rollRarity(rng, effectiveLuck(ctx.luck, ctx.sector), ctx.minRarity);
  const rd = RARITY_DEFS[rarity];
  const affixes = def.implicit ? [{ ...def.implicit }] : [];
  affixes.push(...rollAffixes(rng, 'armor', rarity, rd.affixCount, undefined, affixes.map((a) => a.id)));
  return {
    uid: uid(rng, 'a'),
    kind: 'armor',
    defId: id,
    rarity,
    level: 0,
    tier: ctx.sector,
    armor: Math.round((def.armor + ARMOR_PER_TIER * (ctx.sector - 1)) * rd.armorMult),
    affixes,
    rerolls: 0,
  };
}

/** Objet aléatoire : 75 % arme, 25 % armure. */
export function rollItem(rng: Rng, ctx: LootContext): Item {
  return rng.chance(0.75) ? rollWeapon(rng, ctx) : rollArmor(rng, ctx);
}

export function affixDef(id: string): AffixDef | undefined {
  return AFFIXES_BY_ID[id];
}
