// Création d'une run à partir de la méta-progression et calcul des statistiques du joueur.
import type { MetaSave } from '../meta/meta';
import { alertModifiers, isUnlocked, metaUpgradeModifiers, utilityLevel } from '../meta/meta';
import type { SkillId } from '../defs';
import { createRunState, type RunState } from './runState';
import { makeWeaponItem } from '../loot/items';
import { computePlayerStats } from './playerStats';
import { implantModifiers } from '../implants/implants';
import { PROTOCOLS } from '../../data/metaUpgrades';
import { generateSectorMap } from '../map/sectorMap';
import { deriveRng } from '../rng';
import type { PlayerStats, StatModifier } from '../types';

export function getProtocol(id: string) {
  return PROTOCOLS.find((p) => p.id === id) ?? PROTOCOLS[0];
}

export function createRunFromMeta(meta: MetaSave, seed: string, mode: RunState['mode'] = 'normal'): RunState {
  const proto = getProtocol(meta.selectedProtocol);
  const run = createRunState({
    seed,
    mode,
    protocolId: proto.id,
    primary: makeWeaponItem(proto.primary, 'standard', `start-${proto.primary}`),
    secondary: proto.secondary ? makeWeaponItem(proto.secondary, 'standard', `start-${proto.secondary}`) : null,
    skill: meta.selectedSkill && isUnlocked(meta, `skill:${meta.selectedSkill}`) ? (meta.selectedSkill as SkillId) : proto.skill,
    maxHp: 9999,
    implantSlots: 3 + utilityLevel(meta, 'implant_slot'),
    implantRerolls: utilityLevel(meta, 'implant_reroll'),
    revives: utilityLevel(meta, 'revive'),
    alertLevel: meta.alertLevel,
    startImplants: proto.startImplant ? [{ id: proto.startImplant, level: 1 }] : [],
  });
  run.credits = 40 * utilityLevel(meta, 'starting_credits');
  run.map = generateSectorMap(1, deriveRng(seed, 'map', 1), { eliteBonus: alertModifiers(run.alertLevel).eliteBonus });
  run.hp = computeRunPlayerStats(meta, run).maxHp;
  return run;
}

/** Modificateurs « autres » d'une run (niveaux d'alerte, événements). */
export function runExtraModifiers(run: RunState): StatModifier[] {
  const mods: StatModifier[] = [];
  const alert = alertModifiers(run.alertLevel);
  if (alert.shieldDelayAdd) mods.push({ stat: 'shieldRegenDelay', add: alert.shieldDelayAdd });
  if (alert.healMult !== 1) mods.push({ stat: 'healingPct', add: alert.healMult - 1 });
  const bonusHp = run.bonusMaxHp ?? 0;
  if (bonusHp) mods.push({ stat: 'maxHp', add: bonusHp });
  return mods;
}

export function computeRunPlayerStats(meta: MetaSave, run: RunState): PlayerStats {
  return computePlayerStats({
    meta: metaUpgradeModifiers(meta),
    protocol: getProtocol(run.protocolId).mods,
    armor: run.armor,
    implants: implantModifiers(run.implants),
    other: runExtraModifiers(run),
  });
}
