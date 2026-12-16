// État complet d'une run (sérialisable : sauvegardé entre chaque salle).
import type { SkillId } from '../defs';
import type { ArmorItem, Item, WeaponItem } from '../loot/items';
import type { RngState } from '../rng';
import { createRunStats, type RunStats } from './runStats';

export interface ImplantInstance {
  id: string;
  /** Niveau Mk (1..3) : un doublon améliore l'implant. */
  level: number;
}

export interface RunState {
  version: number;
  seed: string;
  /** Défi du jour, seed imposée… */
  mode: 'normal' | 'daily' | 'custom';
  protocolId: string;
  alertLevel: number;
  sector: number;
  /** Carte du secteur courant (voir core/map/sectorMap.ts). */
  map: unknown;
  /** Nœud courant (id) dans la carte, null avant le premier choix. */
  currentNode: string | null;
  /** Nombre de salles terminées dans la run (sert à dériver les seeds). */
  step: number;
  hp: number;
  primary: WeaponItem | null;
  secondary: WeaponItem | null;
  armor: ArmorItem | null;
  skill: SkillId | null;
  implants: ImplantInstance[];
  implantSlots: number;
  /** Sac : objets en réserve (vente, recyclage, échange). */
  backpack: Item[];
  backpackSize: number;
  credits: number;
  scrap: number;
  /** Noyaux gagnés pendant la run (crédités à la fin). */
  cores: number;
  implantRerolls: number;
  revives: number;
  stats: RunStats;
  /** Événement en attente de résolution, choix d'implant en attente… */
  pending: { implantChoice?: string[]; rewardItem?: Item | null } | null;
  /** Flux RNG persistants entre salles. */
  rngStates: Record<string, RngState>;
  /** Identifiants découverts pendant la run (codex). */
  discovered: { enemies: string[]; weapons: string[]; implants: string[] };
  victory?: boolean;
  over?: boolean;
  /** PV max gagnés par des événements. */
  bonusMaxHp?: number;
  /** Stock du marchand du nœud courant (persisté pour ne pas pouvoir relancer en quittant). */
  shop?: unknown;
}

export const RUN_VERSION = 1;

export function createRunState(params: {
  seed: string;
  protocolId: string;
  primary: WeaponItem | null;
  secondary: WeaponItem | null;
  skill: SkillId | null;
  armor?: ArmorItem | null;
  maxHp: number;
  implantSlots: number;
  implantRerolls: number;
  revives: number;
  alertLevel: number;
  mode?: RunState['mode'];
  startImplants?: ImplantInstance[];
}): RunState {
  return {
    version: RUN_VERSION,
    seed: params.seed,
    mode: params.mode ?? 'normal',
    protocolId: params.protocolId,
    alertLevel: params.alertLevel,
    sector: 1,
    map: null,
    currentNode: null,
    step: 0,
    hp: params.maxHp,
    primary: params.primary,
    secondary: params.secondary,
    armor: params.armor ?? null,
    skill: params.skill,
    implants: params.startImplants ?? [],
    implantSlots: params.implantSlots,
    backpack: [],
    backpackSize: 4,
    credits: 0,
    scrap: 0,
    cores: 0,
    implantRerolls: params.implantRerolls,
    revives: params.revives,
    stats: createRunStats(),
    pending: null,
    rngStates: {},
    discovered: { enemies: [], weapons: [], implants: [] },
  };
}
