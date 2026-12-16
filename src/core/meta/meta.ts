// Méta-progression : état persistant, coûts et gains des améliorations, déblocages, récompenses.
import type { StatModifier } from '../types';
import type { RunState } from '../run/runState';
import {
  ALERT_CORE_BONUS, IMPLANT_PACKS, META_GAIN_RATIO, META_UPGRADES, PROTOCOLS, UTILITIES, VICTORY_CORE_MULT,
  type MetaUpgradeDef,
} from '../../data/metaUpgrades';
import { WEAPONS } from '../../data/weapons';
import { SKILLS } from '../../data/skills';

export const META_VERSION = 2;

export interface GlobalStats {
  runs: number;
  victories: number;
  deaths: number;
  totalKills: number;
  totalDamage: number;
  totalCoresEarned: number;
  bestTime: number | null;
  bestSector: number;
  playTime: number;
}

export interface Codex {
  /** Ennemis rencontrés → nombre d'éliminations. */
  enemies: Record<string, number>;
  weapons: string[];
  implants: string[];
  bosses: string[];
}

export interface RunSummary {
  victory: boolean;
  sector: number;
  time: number;
  kills: number;
  damage: number;
  bestWeapon: string | null;
  cores: number;
  cause: string | null;
  seed: string;
  protocol: string;
  alertLevel: number;
}

export interface MetaSave {
  version: number;
  cores: number;
  /** Niveau de chaque augmentation (id → niveau). */
  upgrades: Record<string, number>;
  utilities: Record<string, number>;
  /** Déblocages : 'weapon:railgun', 'skill:cloak', 'pack:cryo', 'protocol:infiltrator'. */
  unlocks: string[];
  selectedProtocol: string;
  /** Compétence de départ choisie (null = celle du protocole). */
  selectedSkill?: string | null;
  alertLevel: number;
  maxAlertLevel: number;
  codex: Codex;
  stats: GlobalStats;
  lastRun: RunSummary | null;
  /** Premier passage à la Clinique (dialogue d'introduction). */
  introSeen: boolean;
}

export function createMeta(): MetaSave {
  return {
    version: META_VERSION,
    cores: 0,
    upgrades: {},
    utilities: {},
    unlocks: [],
    selectedProtocol: 'assault',
    alertLevel: 0,
    maxAlertLevel: 0,
    codex: { enemies: {}, weapons: [], implants: [], bosses: [] },
    stats: { runs: 0, victories: 0, deaths: 0, totalKills: 0, totalDamage: 0, totalCoresEarned: 0, bestTime: null, bestSector: 0, playTime: 0 },
    lastRun: null,
    introSeen: false,
  };
}

// --- Augmentations --------------------------------------------------------------

/** Coût du niveau `n` (1 = premier achat) : base × croissance^(n−1). */
export function upgradeCostAt(def: MetaUpgradeDef, n: number): number {
  return Math.round(def.baseCost * Math.pow(def.growth, n - 1));
}

/** Coût total pour acheter tous les niveaux jusqu'à `n`. */
export function totalUpgradeCost(def: MetaUpgradeDef, n: number): number {
  let s = 0;
  for (let i = 1; i <= n; i++) s += upgradeCostAt(def, i);
  return s;
}

/** Fraction du gain total apportée par le niveau `n` : r^(n−1) × (1−r) / (1−r^N). */
export function gainFraction(def: MetaUpgradeDef, n: number): number {
  const r = META_GAIN_RATIO;
  return (Math.pow(r, n - 1) * (1 - r)) / (1 - Math.pow(r, def.levels));
}

/** Fraction cumulée au niveau `level` (0 → 0, N → 1). */
export function cumulativeFraction(def: MetaUpgradeDef, level: number): number {
  const r = META_GAIN_RATIO;
  const l = Math.max(0, Math.min(def.levels, level));
  return (1 - Math.pow(r, l)) / (1 - Math.pow(r, def.levels));
}

export function metaUpgradeModifiers(meta: MetaSave): StatModifier[] {
  const mods: StatModifier[] = [];
  for (const def of META_UPGRADES) {
    const lvl = meta.upgrades[def.id] ?? 0;
    if (lvl <= 0) continue;
    const f = cumulativeFraction(def, lvl);
    for (const t of def.totals) mods.push({ stat: t.stat, add: t.total * f });
  }
  return mods;
}

export type PurchaseResult = 'ok' | 'max' | 'cost';

export function buyUpgrade(meta: MetaSave, id: string, infinite = false): PurchaseResult {
  const def = META_UPGRADES.find((d) => d.id === id);
  if (!def) return 'max';
  const lvl = meta.upgrades[id] ?? 0;
  if (lvl >= def.levels) return 'max';
  const cost = upgradeCostAt(def, lvl + 1);
  if (!infinite && meta.cores < cost) return 'cost';
  if (!infinite) meta.cores -= cost;
  meta.upgrades[id] = lvl + 1;
  return 'ok';
}

export function utilityLevel(meta: MetaSave, id: string): number {
  return meta.utilities[id] ?? 0;
}

export function buyUtility(meta: MetaSave, id: string, infinite = false): PurchaseResult {
  const def = UTILITIES.find((u) => u.id === id);
  if (!def) return 'max';
  const lvl = utilityLevel(meta, id);
  if (lvl >= def.costs.length) return 'max';
  const cost = def.costs[lvl];
  if (!infinite && meta.cores < cost) return 'cost';
  if (!infinite) meta.cores -= cost;
  meta.utilities[id] = lvl + 1;
  return 'ok';
}

// --- Déblocages -----------------------------------------------------------------

export function isUnlocked(meta: MetaSave, key: string): boolean {
  const [kind, id] = key.split(':');
  if (kind === 'weapon') return (WEAPONS.find((w) => w.id === id)?.unlockCost ?? 1) === 0 || meta.unlocks.includes(key);
  if (kind === 'skill') return (SKILLS.find((s) => s.id === id)?.unlockCost ?? 1) === 0 || meta.unlocks.includes(key);
  if (kind === 'protocol') return (PROTOCOLS.find((p) => p.id === id)?.cost ?? 1) === 0 || meta.unlocks.includes(key);
  return meta.unlocks.includes(key);
}

export function unlockCost(key: string): number {
  const [kind, id] = key.split(':');
  if (kind === 'weapon') return WEAPONS.find((w) => w.id === id)?.unlockCost ?? 0;
  if (kind === 'skill') return SKILLS.find((s) => s.id === id)?.unlockCost ?? 0;
  if (kind === 'protocol') return PROTOCOLS.find((p) => p.id === id)?.cost ?? 0;
  if (kind === 'pack') return IMPLANT_PACKS.find((p) => p.id === id)?.cost ?? 0;
  return 0;
}

export function buyUnlock(meta: MetaSave, key: string, infinite = false): PurchaseResult {
  if (isUnlocked(meta, key)) return 'max';
  const cost = unlockCost(key);
  if (!infinite && meta.cores < cost) return 'cost';
  if (!infinite) meta.cores -= cost;
  meta.unlocks.push(key);
  return 'ok';
}

export function unlockedWeapons(meta: MetaSave): string[] {
  return WEAPONS.filter((w) => isUnlocked(meta, `weapon:${w.id}`)).map((w) => w.id);
}

export function unlockedSkills(meta: MetaSave): string[] {
  return SKILLS.filter((s) => isUnlocked(meta, `skill:${s.id}`)).map((s) => s.id);
}

export function unlockedPacks(meta: MetaSave): string[] {
  return meta.unlocks.filter((u) => u.startsWith('pack:')).map((u) => u.slice(5));
}

// --- Récompenses -----------------------------------------------------------------

/** Noyaux crédités en fin de run : gains de la run × 1,5 si victoire × (1 + 15 % par niveau d'alerte). */
export function coresForRun(runCores: number, victory: boolean, alertLevel: number): number {
  return Math.round(runCores * (victory ? VICTORY_CORE_MULT : 1) * (1 + ALERT_CORE_BONUS * alertLevel));
}

/** Intègre une run terminée dans la méta (Noyaux, statistiques, codex). Renvoie le résumé. */
export function applyRunEnd(meta: MetaSave, run: RunState, victory: boolean, bestWeapon: string | null): RunSummary {
  const cores = coresForRun(run.cores, victory, run.alertLevel);
  meta.cores += cores;
  const s = meta.stats;
  s.runs++;
  if (victory) {
    s.victories++;
    if (s.bestTime === null || run.stats.time < s.bestTime) s.bestTime = run.stats.time;
    if (run.alertLevel >= meta.maxAlertLevel && meta.maxAlertLevel < 10) meta.maxAlertLevel = run.alertLevel + 1;
  } else s.deaths++;
  s.totalKills += run.stats.kills;
  s.totalDamage += run.stats.damageDealt;
  s.totalCoresEarned += cores;
  s.bestSector = Math.max(s.bestSector, victory ? 5 : run.sector);
  s.playTime += run.stats.time;
  for (const [id, n] of Object.entries(run.stats.killsByEnemy)) meta.codex.enemies[id] = (meta.codex.enemies[id] ?? 0) + n;
  for (const id of run.discovered.enemies) meta.codex.enemies[id] ??= 0;
  for (const id of run.discovered.weapons) if (!meta.codex.weapons.includes(id)) meta.codex.weapons.push(id);
  for (const id of run.discovered.implants) if (!meta.codex.implants.includes(id)) meta.codex.implants.push(id);
  const summary: RunSummary = {
    victory,
    sector: run.sector,
    time: run.stats.time,
    kills: run.stats.kills,
    damage: run.stats.damageDealt,
    bestWeapon,
    cores,
    cause: victory ? null : run.stats.deathCause ?? 'Inconnue',
    seed: run.seed,
    protocol: run.protocolId,
    alertLevel: run.alertLevel,
  };
  meta.lastRun = summary;
  return summary;
}

// --- Niveaux d'alerte -------------------------------------------------------------

export interface AlertModifiers {
  enemyHpMult: number;
  healMult: number;
  extraEliteMods: number;
  bossSpeedMult: number;
  priceMult: number;
  trapMult: number;
  shieldDelayAdd: number;
  eliteBonus: number;
  enemyDamageMult: number;
  helixPhase4: boolean;
}

export function alertModifiers(level: number): AlertModifiers {
  return {
    enemyHpMult: level >= 1 ? 1.2 : 1,
    healMult: level >= 2 ? 0.5 : 1,
    extraEliteMods: level >= 3 ? 1 : 0,
    bossSpeedMult: level >= 4 ? 1.2 : 1,
    priceMult: level >= 5 ? 1.3 : 1,
    trapMult: level >= 6 ? 2 : 1,
    shieldDelayAdd: level >= 7 ? 2 : 0,
    eliteBonus: level >= 8 ? 1 : 0,
    enemyDamageMult: level >= 9 ? 1.2 : 1,
    helixPhase4: level >= 10,
  };
}
