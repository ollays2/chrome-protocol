// Logique des implants : modificateurs, comptage des tags, synergies, choix proposés.
import type { Rng } from '../rng';
import type { StatModifier } from '../types';
import type { ImplantInstance } from '../run/runState';
import { IMPLANTS, IMPLANTS_BY_ID, IMPLANT_TAGS, SYNERGIES, type ImplantTag } from '../../data/implants';

export const SYNERGY_THRESHOLD = 3;
export const MAX_IMPLANT_LEVEL = 3;
export const IMPLANT_LEVEL_BONUS = 0.5;

/** Facteur d'effet selon le niveau Mk (I = 1, II = 1,5, III = 2). */
export function levelFactor(level: number): number {
  return 1 + IMPLANT_LEVEL_BONUS * (Math.max(1, level) - 1);
}

function scaleMod(m: StatModifier, k: number): StatModifier {
  return { stat: m.stat, add: m.add !== undefined ? m.add * k : undefined, mult: m.mult !== undefined ? 1 + (m.mult - 1) * k : undefined };
}

export function countTags(implants: readonly ImplantInstance[]): Record<ImplantTag, number> {
  const out = Object.fromEntries(IMPLANT_TAGS.map((t) => [t, 0])) as Record<ImplantTag, number>;
  for (const inst of implants) {
    const def = IMPLANTS_BY_ID[inst.id];
    if (!def) continue;
    for (const t of def.tags) out[t]++;
  }
  return out;
}

export function activeSynergies(implants: readonly ImplantInstance[]): ImplantTag[] {
  const c = countTags(implants);
  return IMPLANT_TAGS.filter((t) => c[t] >= SYNERGY_THRESHOLD);
}

/** Modificateurs de statistiques des implants et des synergies actives. */
export function implantModifiers(implants: readonly ImplantInstance[]): StatModifier[] {
  const mods: StatModifier[] = [];
  for (const inst of implants) {
    const def = IMPLANTS_BY_ID[inst.id];
    if (!def) continue;
    const k = levelFactor(inst.level);
    for (const m of def.mods) mods.push(scaleMod(m, k));
  }
  for (const tag of activeSynergies(implants)) mods.push(...SYNERGIES[tag].mods);
  return mods;
}

export type AddImplantResult = 'added' | 'upgraded' | 'maxed' | 'full';

/**
 * Ajoute un implant : un doublon monte de niveau (Mk II, Mk III) ;
 * s'il n'y a plus d'emplacement libre, renvoie 'full' (le joueur doit en remplacer un).
 */
export function addImplant(implants: ImplantInstance[], slots: number, id: string): AddImplantResult {
  const existing = implants.find((i) => i.id === id);
  if (existing) {
    if (existing.level >= MAX_IMPLANT_LEVEL) return 'maxed';
    existing.level++;
    return 'upgraded';
  }
  if (implants.length >= slots) return 'full';
  implants.push({ id, level: 1 });
  return 'added';
}

export function replaceImplant(implants: ImplantInstance[], index: number, id: string): ImplantInstance | null {
  const old = implants[index] ?? null;
  implants[index] = { id, level: 1 };
  return old;
}

/** Implants disponibles selon les paquets débloqués. */
export function implantPool(unlockedPacks: readonly string[]): string[] {
  return IMPLANTS.filter((i) => !i.pack || unlockedPacks.includes(i.pack)).map((i) => i.id);
}

/**
 * Propose `n` implants distincts. Les implants déjà au niveau max sont exclus,
 * et au moins une proposition partage un tag avec les implants possédés (pour viser une synergie).
 */
export function rollImplantChoices(rng: Rng, pool: readonly string[], owned: readonly ImplantInstance[], n = 3): string[] {
  const maxed = new Set(owned.filter((o) => o.level >= MAX_IMPLANT_LEVEL).map((o) => o.id));
  const candidates = pool.filter((id) => !maxed.has(id));
  if (candidates.length <= n) return rng.shuffle(candidates);
  const ownedTags = new Set(owned.flatMap((o) => IMPLANTS_BY_ID[o.id]?.tags ?? []));
  const picks = rng.sample(candidates, n);
  if (ownedTags.size > 0 && !picks.some((id) => IMPLANTS_BY_ID[id].tags.some((t) => ownedTags.has(t)))) {
    const related = candidates.filter((id) => !picks.includes(id) && IMPLANTS_BY_ID[id].tags.some((t) => ownedTags.has(t)));
    if (related.length > 0) picks[n - 1] = rng.pick(related);
  }
  return picks;
}

export function implantEffects(implants: readonly ImplantInstance[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const inst of implants) {
    const def = IMPLANTS_BY_ID[inst.id];
    if (def?.effect) out.set(def.effect, (out.get(def.effect) ?? 0) + levelFactor(inst.level));
  }
  return out;
}
