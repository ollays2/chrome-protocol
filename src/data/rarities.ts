// Raretés : poids de tirage, bonus de dégâts, nombre d'affixes, prix.
import type { Rarity } from '../core/types';

export interface RarityDef {
  id: Rarity;
  name: string;
  /** Poids de base (chance 0). */
  weight: number;
  /** Sensibilité à la chance : poids × (1 + facteurChance × luckScale). */
  luckScale: number;
  /** Multiplicateur des dégâts de base de l'arme. */
  damageMult: number;
  /** Bonus d'armure pour les armures de combat. */
  armorMult: number;
  affixCount: number;
  /** Position dans l'échelle des valeurs d'affixes (0..1). */
  affixTier: number;
  buyPrice: number;
  scrapValue: number;
}

export const RARITY_DEFS: Record<Rarity, RarityDef> = {
  standard: { id: 'standard', name: 'Standard', weight: 55, luckScale: -0.6, damageMult: 1.0, armorMult: 1.0, affixCount: 0, affixTier: 0, buyPrice: 40, scrapValue: 5 },
  advanced: { id: 'advanced', name: 'Avancé', weight: 27, luckScale: 0, damageMult: 1.1, armorMult: 1.15, affixCount: 1, affixTier: 0.1, buyPrice: 80, scrapValue: 10 },
  rare: { id: 'rare', name: 'Rare', weight: 12, luckScale: 1, damageMult: 1.2, armorMult: 1.3, affixCount: 2, affixTier: 0.25, buyPrice: 140, scrapValue: 20 },
  epic: { id: 'epic', name: 'Épique', weight: 4.5, luckScale: 2, damageMult: 1.35, armorMult: 1.5, affixCount: 3, affixTier: 0.45, buyPrice: 220, scrapValue: 35 },
  legendary: { id: 'legendary', name: 'Légendaire', weight: 1.3, luckScale: 3, damageMult: 1.5, armorMult: 1.7, affixCount: 3, affixTier: 0.6, buyPrice: 350, scrapValue: 60 },
  prototype: { id: 'prototype', name: 'Prototype', weight: 0.2, luckScale: 4, damageMult: 1.5, armorMult: 1.7, affixCount: 2, affixTier: 0.6, buyPrice: 500, scrapValue: 80 },
};

/** Chance effective ajoutée par secteur (le loot s'améliore en montant dans la Spire). */
export const SECTOR_LUCK_BONUS = 15;
