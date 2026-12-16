// Méta-progression de la Clinique : augmentations, utilitaires, protocoles, niveaux d'alerte.
import type { StatModifier } from '../core/types';
import type { SkillId } from '../core/defs';

export interface MetaUpgradeDef {
  id: string;
  name: string;
  description: string;
  /** Gains totaux au niveau maximum (répartis avec rendement décroissant). */
  totals: { stat: StatModifier['stat']; total: number }[];
  levels: number;
  baseCost: number;
  growth: number;
  /** Format d'affichage du premier gain. */
  unit: 'int' | 'pct';
}

/** Raison géométrique des gains : chaque niveau rapporte 80 % du précédent. */
export const META_GAIN_RATIO = 0.8;

export const META_UPGRADES: MetaUpgradeDef[] = [
  { id: 'hp', name: 'Châssis renforcé', description: 'PV max', totals: [{ stat: 'maxHp', total: 100 }], levels: 10, baseCost: 8, growth: 1.4, unit: 'int' },
  { id: 'shield', name: 'Projecteur de bouclier', description: 'Bouclier max', totals: [{ stat: 'maxShield', total: 60 }], levels: 8, baseCost: 8, growth: 1.4, unit: 'int' },
  { id: 'damage', name: 'Myofibrilles', description: 'Dégâts', totals: [{ stat: 'damagePct', total: 0.4 }], levels: 10, baseCost: 12, growth: 1.45, unit: 'pct' },
  { id: 'crit', name: 'Coprocesseur de visée', description: 'Chance et dégâts critiques', totals: [{ stat: 'critChance', total: 0.12 }, { stat: 'critDamage', total: 0.4 }], levels: 8, baseCost: 10, growth: 1.45, unit: 'pct' },
  { id: 'speed', name: 'Tendons synthétiques', description: 'Vitesse', totals: [{ stat: 'speed', total: 26 }], levels: 5, baseCost: 10, growth: 1.5, unit: 'int' },
  { id: 'armor', name: 'Derme carbone', description: 'Armure', totals: [{ stat: 'armor', total: 30 }], levels: 8, baseCost: 10, growth: 1.45, unit: 'int' },
  { id: 'luck', name: 'Algorithme de fortune', description: 'Chance', totals: [{ stat: 'luck', total: 60 }], levels: 8, baseCost: 8, growth: 1.4, unit: 'int' },
  { id: 'energy', name: 'Cellule d\'énergie', description: 'Énergie max et régénération', totals: [{ stat: 'maxEnergy', total: 40 }, { stat: 'energyRegen', total: 2 }], levels: 6, baseCost: 8, growth: 1.4, unit: 'int' },
];

export interface UtilityDef {
  id: string;
  name: string;
  description: string;
  /** Coût de chaque niveau. */
  costs: number[];
}

export const UTILITIES: UtilityDef[] = [
  { id: 'implant_reroll', name: 'Relance d\'implants', description: '+1 relance des choix d\'implants par run', costs: [30, 60, 120] },
  { id: 'revive', name: 'Sauvegarde de secours', description: 'Une résurrection par run', costs: [150] },
  { id: 'implant_slot', name: 'Emplacement d\'implant', description: '+1 emplacement d\'implant', costs: [120, 250] },
  { id: 'starting_credits', name: 'Compte offshore', description: '+40 crédits au départ par niveau', costs: [20, 45] },
];

export interface ProtocolDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  primary: string;
  secondary: string | null;
  skill: SkillId;
  mods: StatModifier[];
  startImplant?: string;
  color: number;
}

export const PROTOCOLS: ProtocolDef[] = [
  { id: 'assault', name: 'Assaut', description: 'Fusil à plasma, Onde de choc. +10 % dégâts.', cost: 0, primary: 'plasma_rifle', secondary: 'laser_pistol', skill: 'shockwave', mods: [{ stat: 'damagePct', add: 0.1 }], color: 0xff2bd6 },
  { id: 'infiltrator', name: 'Infiltrateur', description: 'Lame, pistolet laser, Camouflage. +15 % critique, +10 % vitesse, −20 PV.', cost: 60, primary: 'monoblade', secondary: 'laser_pistol', skill: 'cloak', mods: [{ stat: 'critChance', add: 0.15 }, { stat: 'speed', mult: 1.1 }, { stat: 'maxHp', add: -20 }], color: 0xb05cff },
  { id: 'drone_engineer', name: 'Ingénieur drones', description: 'Lanceur de drones, Tourelle. Implant Drone au départ.', cost: 80, primary: 'drone_launcher', secondary: 'laser_pistol', skill: 'turret', mods: [{ stat: 'allyDamagePct', add: 0.1 }], startImplant: 'command_relay', color: 0x3dff8a },
  { id: 'technomancer', name: 'Technomancien EMP', description: 'Fouet à arc, SMG à impulsions, Hack. +25 % dégâts EMP.', cost: 100, primary: 'arc_whip', secondary: 'pulse_smg', skill: 'hack', mods: [{ stat: 'typeDamage.emp', add: 0.25 }], color: 0x48c8ff },
];

/** Paquets d'implants de l'Arsenal. */
export const IMPLANT_PACKS: { id: string; name: string; cost: number }[] = [
  { id: 'cryo', name: 'Paquet Cryo', cost: 40 },
  { id: 'nanites', name: 'Paquet Nanites', cost: 40 },
  { id: 'drone', name: 'Paquet Drone', cost: 40 },
  { id: 'hack', name: 'Paquet Hack', cost: 40 },
];

export interface AlertLevelDef {
  level: number;
  name: string;
  description: string;
}

/** Niveaux d'alerte cumulatifs (débloqués après la première victoire). +15 % de Noyaux par niveau. */
export const ALERT_LEVELS: AlertLevelDef[] = [
  { level: 1, name: 'Vigilance', description: 'Ennemis +20 % PV' },
  { level: 2, name: 'Rationnement', description: 'Soins −50 %' },
  { level: 3, name: 'Escouades d\'élite', description: 'Élites : +1 modificateur' },
  { level: 4, name: 'Protocole de chasse', description: 'Boss 20 % plus rapides' },
  { level: 5, name: 'Inflation', description: 'Prix du marchand +30 %' },
  { level: 6, name: 'Zone piégée', description: 'Dégâts des pièges ×2' },
  { level: 7, name: 'Interférences', description: 'Délai du bouclier +2 s' },
  { level: 8, name: 'Mobilisation', description: 'Plus de salles d\'élite' },
  { level: 9, name: 'Arsenal militaire', description: 'Ennemis +20 % dégâts' },
  { level: 10, name: 'Singularité', description: 'HELIX gagne une 4e phase' },
];

export const ALERT_CORE_BONUS = 0.15;
export const VICTORY_CORE_MULT = 1.5;
