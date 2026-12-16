// Marchand et atelier : prix, stock, améliorations, relances, recyclage (logique pure).
import type { Rng } from '../rng';
import type { Item } from '../loot/items';
import { MAX_UPGRADE_LEVEL } from '../loot/items';
import { RARITY_DEFS } from '../../data/rarities';
import { rollArmor, rollWeapon, rerollAffix, type LootContext } from '../loot/loot';

// --- Atelier -----------------------------------------------------------------

/** Coût en Ferraille pour passer au niveau `target` (1..10) : ceil(8 × 1,35^target). */
export function upgradeCost(target: number): number {
  return Math.ceil(8 * Math.pow(1.35, target));
}

export function canUpgrade(item: Item, scrap: number): boolean {
  return item.level < MAX_UPGRADE_LEVEL && scrap >= upgradeCost(item.level + 1);
}

export function upgradeItem(item: Item): Item {
  if (item.level >= MAX_UPGRADE_LEVEL) return item;
  return { ...item, level: item.level + 1 } as Item;
}

/** Coût d'une relance d'affixe : 15 × (1 + relances déjà faites). */
export function rerollCost(item: Item): number {
  return 15 * (1 + item.rerolls);
}

export function rerollItemAffix(item: Item, index: number, rng: Rng): Item {
  return rerollAffix(item, index, rng);
}

/** Ferraille obtenue en recyclant un objet (rareté + améliorations investies). */
export function scrapValue(item: Item): number {
  let invested = 0;
  for (let l = 1; l <= item.level; l++) invested += upgradeCost(l);
  return RARITY_DEFS[item.rarity].scrapValue + Math.floor(invested * 0.4);
}

// --- Marchand ----------------------------------------------------------------

export const SELL_RATIO = 0.3;

export function buyPrice(item: Item, sector: number, priceMult = 1): number {
  return Math.round(RARITY_DEFS[item.rarity].buyPrice * (1 + 0.25 * (sector - 1)) * (1 + 0.1 * item.level) * priceMult);
}

export function sellPrice(item: Item, sector: number): number {
  return Math.round(buyPrice(item, sector) * SELL_RATIO);
}

export type ShopEntry =
  | { kind: 'item'; item: Item; price: number; sold?: boolean }
  | { kind: 'heal'; amountPct: number; price: number; sold?: boolean }
  | { kind: 'implant'; price: number; sold?: boolean }
  | { kind: 'scrap'; amount: number; price: number; sold?: boolean };

export function generateShopStock(rng: Rng, ctx: LootContext, priceMult = 1): ShopEntry[] {
  const out: ShopEntry[] = [];
  for (let i = 0; i < 3; i++) {
    const item = rollWeapon(rng, ctx);
    out.push({ kind: 'item', item, price: buyPrice(item, ctx.sector, priceMult) });
  }
  const armor = rollArmor(rng, ctx);
  out.push({ kind: 'item', item: armor, price: buyPrice(armor, ctx.sector, priceMult) });
  out.push({ kind: 'heal', amountPct: 0.4, price: Math.round(40 * (1 + 0.2 * (ctx.sector - 1)) * priceMult) });
  out.push({ kind: 'implant', price: Math.round(90 * (1 + 0.2 * (ctx.sector - 1)) * priceMult) });
  out.push({ kind: 'scrap', amount: 20, price: Math.round(35 * priceMult) });
  return out;
}
