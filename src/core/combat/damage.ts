// Formule de dégâts du jeu. Tout est ici, documenté et testé (tests/damage.test.ts).
//
//   brut     = base × (1 + 0,08 × niveau d'amélioration)
//            × (1 + Σ bonus % additifs [généraux + du type])
//            × Π multiplicateurs spéciaux
//   critique = brut × dégâtsCrit  si tirage < chanceCrit (plafonnée à 100 %)
//   aprèsRés = critique × (1 − résistance[type])     résistance ∈ [−1 ; 0,9]
//   bouclier : absorbe avant l'armure (EMP ×2,5 contre les boucliers)
//   final    = reste × 100 / (100 + armure)          rendement décroissant
//   final    = max(1, arrondi(final))
import type { DamageType, Resistances } from '../types';

export const UPGRADE_DAMAGE_PER_LEVEL = 0.08;
export const EMP_SHIELD_MULT = 2.5;
export const ARMOR_K = 100;

export interface AttackInput {
  baseDamage: number;
  type: DamageType;
  upgradeLevel?: number;
  /** Somme des bonus additifs applicables (général + type). */
  damagePct?: number;
  /** Multiplicateurs spéciaux (synergies, exécution…). */
  multipliers?: readonly number[];
  critChance?: number;
  critDamage?: number;
  /** Tirage aléatoire dans [0;1[ pour le critique (injecté pour la testabilité). */
  critRoll?: number;
  /** Force le critique (camouflage optique…). */
  forceCrit?: boolean;
}

export interface DefenseProfile {
  resistances?: Resistances;
  armor?: number;
  /** Bouclier actuel de la cible. */
  shield?: number;
}

export interface HitResult {
  raw: number;
  isCrit: boolean;
  afterResist: number;
  /** Points de bouclier retirés. */
  shieldDamage: number;
  /** Points de vie retirés. */
  hpDamage: number;
  /** Total affiché (bouclier + PV). */
  total: number;
  /** Faiblesse (résistance < 0) ou résistance (> 0) : sert à l'affichage. */
  effectiveness: 'weak' | 'normal' | 'resist';
}

export function clampResistance(r: number): number {
  return Math.max(-1, Math.min(0.9, r));
}

export function armorFactor(armor: number): number {
  return ARMOR_K / (ARMOR_K + Math.max(0, armor));
}

/** Dégâts avant critique et défenses. */
export function rawDamage(input: AttackInput): number {
  const lvl = input.upgradeLevel ?? 0;
  let dmg = input.baseDamage * (1 + UPGRADE_DAMAGE_PER_LEVEL * lvl) * (1 + (input.damagePct ?? 0));
  for (const m of input.multipliers ?? []) dmg *= m;
  return Math.max(0, dmg);
}

export function computeHit(input: AttackInput, def: DefenseProfile = {}): HitResult {
  const raw = rawDamage(input);
  const critChance = Math.min(1, Math.max(0, input.critChance ?? 0));
  const isCrit = input.forceCrit === true || (input.critRoll ?? 1) < critChance;
  const critted = isCrit ? raw * Math.max(1, input.critDamage ?? 1.5) : raw;

  const res = clampResistance(def.resistances?.[input.type] ?? 0);
  const afterResist = critted * (1 - res);

  // Bouclier : absorbe avant l'armure, l'EMP le détruit plus vite
  let shieldDamage = 0;
  let remaining = afterResist;
  const shield = Math.max(0, def.shield ?? 0);
  if (shield > 0 && remaining > 0) {
    const shieldMult = input.type === 'emp' ? EMP_SHIELD_MULT : 1;
    const potential = remaining * shieldMult;
    if (potential <= shield) {
      shieldDamage = potential;
      remaining = 0;
    } else {
      shieldDamage = shield;
      remaining = (potential - shield) / shieldMult;
    }
  }

  let hpDamage = remaining > 0 ? remaining * armorFactor(def.armor ?? 0) : 0;
  shieldDamage = Math.round(shieldDamage);
  hpDamage = Math.round(hpDamage);
  // Un coup qui touche inflige toujours au moins 1 point
  if (afterResist > 0 && shieldDamage + hpDamage < 1) {
    if (shield > 0 && shieldDamage === 0 && remaining === 0) shieldDamage = 1;
    else hpDamage = 1;
  }

  return {
    raw,
    isCrit,
    afterResist,
    shieldDamage,
    hpDamage,
    total: shieldDamage + hpDamage,
    effectiveness: res < -0.05 ? 'weak' : res > 0.05 ? 'resist' : 'normal',
  };
}

/**
 * Dégâts subis par le joueur : le bouclier absorbe d'abord (sans armure),
 * puis l'armure réduit les dégâts sur les PV.
 */
export function computePlayerDamageTaken(
  amount: number,
  armor: number,
  shield: number,
): { shieldDamage: number; hpDamage: number } {
  if (amount <= 0) return { shieldDamage: 0, hpDamage: 0 };
  const shieldDamage = Math.min(shield, amount);
  const rest = amount - shieldDamage;
  const hpDamage = rest > 0 ? Math.max(1, Math.round(rest * armorFactor(armor))) : 0;
  return { shieldDamage, hpDamage };
}
