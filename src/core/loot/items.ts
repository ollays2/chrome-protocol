// Objets possédés pendant une run (instances avec rareté, niveau et affixes).
import type { Rarity } from '../types';

export interface AffixRoll {
  id: string;
  /** Valeur tirée (ex. 0,15 pour +15 %). */
  value: number;
}

interface ItemBase {
  uid: string;
  defId: string;
  rarity: Rarity;
  /** Niveau d'amélioration de l'atelier (0..10). */
  level: number;
  /** Secteur où l'objet a été trouvé (1..4) : les objets des secteurs avancés sont plus puissants. */
  tier: number;
  affixes: AffixRoll[];
  /** Effet unique (légendaire ou prototype). */
  special?: string;
  /** Nombre de relances d'affixe déjà effectuées (coût croissant). */
  rerolls: number;
}

export interface WeaponItem extends ItemBase {
  kind: 'weapon';
}

export interface ArmorItem extends ItemBase {
  kind: 'armor';
  armor: number;
}

export type Item = WeaponItem | ArmorItem;

let uidCounter = 0;
/** Identifiant unique local. Déterministe si on fournit un préfixe issu de la seed. */
export function nextUid(prefix = 'it'): string {
  uidCounter++;
  return `${prefix}-${uidCounter.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function makeWeaponItem(defId: string, rarity: Rarity = 'standard', uid = nextUid('w'), tier = 1): WeaponItem {
  return { uid, kind: 'weapon', defId, rarity, level: 0, tier, affixes: [], rerolls: 0 };
}

/** Bonus de dégâts par tier d'objet. */
export const TIER_DAMAGE_BONUS = 0.15;

export const MAX_UPGRADE_LEVEL = 10;
