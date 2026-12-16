// Implants (passifs). 3 tags identiques sur l'ensemble des implants équipés = synergie.
// Les valeurs indiquées sont celles du Mk I ; chaque niveau supplémentaire ajoute +50 %.
import type { StatModifier } from '../core/types';

export const IMPLANT_TAGS = ['plasma', 'emp', 'thermal', 'cryo', 'nanites', 'crit', 'drone', 'speed', 'defense', 'hack'] as const;
export type ImplantTag = (typeof IMPLANT_TAGS)[number];

export const TAG_LABELS: Record<ImplantTag, string> = {
  plasma: 'Plasma', emp: 'EMP', thermal: 'Thermique', cryo: 'Cryo', nanites: 'Nanites',
  crit: 'Critique', drone: 'Drone', speed: 'Vitesse', defense: 'Défense', hack: 'Hack',
};

export const TAG_COLORS: Record<ImplantTag, number> = {
  plasma: 0xff2bd6, emp: 0x48c8ff, thermal: 0xff8a1f, cryo: 0x9ff3ff, nanites: 0x7dff4a,
  crit: 0xffe14d, drone: 0x3dff8a, speed: 0x00f0ff, defense: 0x8a9cff, hack: 0xb05cff,
};

/** Effets spéciaux non statistiques (gérés dans game/implants/effects.ts). */
export type ImplantEffect = 'kill_energy' | 'room_heal' | 'dash_damage' | 'auto_drone' | 'crit_energy';

export interface ImplantDef {
  id: string;
  name: string;
  description: string;
  tags: ImplantTag[];
  mods: StatModifier[];
  effect?: ImplantEffect;
  /** Paquet de l'Arsenal requis (absent = disponible dès le départ). */
  pack?: string;
}

export const IMPLANTS: ImplantDef[] = [
  { id: 'plasma_capacitor', name: 'Condensateur à plasma', tags: ['plasma'], description: '+20 % dégâts plasma', mods: [{ stat: 'typeDamage.plasma', add: 0.2 }] },
  { id: 'containment_coil', name: 'Bobine de confinement', tags: ['plasma', 'defense'], description: '+15 % dégâts plasma, +10 armure', mods: [{ stat: 'typeDamage.plasma', add: 0.15 }, { stat: 'armor', add: 10 }] },
  { id: 'ionized_injector', name: 'Injecteur ionisé', tags: ['plasma', 'crit'], description: '+15 % dégâts plasma, +5 % critique', mods: [{ stat: 'typeDamage.plasma', add: 0.15 }, { stat: 'critChance', add: 0.05 }] },

  { id: 'ion_capacitor', name: 'Condensateur ionique', tags: ['emp'], description: '+20 % dégâts EMP', mods: [{ stat: 'typeDamage.emp', add: 0.2 }] },
  { id: 'pocket_jammer', name: 'Brouilleur de poche', tags: ['emp', 'hack'], description: '+15 % dégâts EMP, −10 % recharge des compétences', mods: [{ stat: 'typeDamage.emp', add: 0.15 }, { stat: 'skillCooldownPct', add: 0.1 }] },
  { id: 'circuit_breaker', name: 'Disjoncteur', tags: ['emp', 'defense'], description: '+15 % dégâts EMP, +15 bouclier', mods: [{ stat: 'typeDamage.emp', add: 0.15 }, { stat: 'maxShield', add: 15 }] },

  { id: 'subdermal_thermite', name: 'Thermite sous-cutanée', tags: ['thermal'], description: '+20 % dégâts thermiques, +8 % chance d\'effet', mods: [{ stat: 'typeDamage.thermal', add: 0.2 }, { stat: 'statusChance', add: 0.08 }] },
  { id: 'thermal_myelin', name: 'Myélines thermiques', tags: ['thermal', 'defense'], description: '+15 % dégâts thermiques, +10 armure', mods: [{ stat: 'typeDamage.thermal', add: 0.15 }, { stat: 'armor', add: 10 }] },
  { id: 'pyro_synapses', name: 'Pyro-synapses', tags: ['thermal', 'speed'], description: '+15 % dégâts thermiques, +6 % vitesse', mods: [{ stat: 'typeDamage.thermal', add: 0.15 }, { stat: 'speed', mult: 1.06 }] },

  { id: 'cryo_pump', name: 'Cryo-pompe', tags: ['cryo'], pack: 'cryo', description: '+20 % dégâts cryo, +8 % chance d\'effet', mods: [{ stat: 'typeDamage.cryo', add: 0.2 }, { stat: 'statusChance', add: 0.08 }] },
  { id: 'cold_blood', name: 'Sang synthétique froid', tags: ['cryo', 'defense'], pack: 'cryo', description: '+15 % dégâts cryo, +20 PV max', mods: [{ stat: 'typeDamage.cryo', add: 0.15 }, { stat: 'maxHp', add: 20 }] },
  { id: 'crystallizer', name: 'Cristallisoir', tags: ['cryo', 'crit'], pack: 'cryo', description: '+15 % dégâts cryo, +15 % dégâts critiques', mods: [{ stat: 'typeDamage.cryo', add: 0.15 }, { stat: 'critDamage', add: 0.15 }] },

  { id: 'nanite_hive', name: 'Ruche nanitique', tags: ['nanites'], pack: 'nanites', description: '+20 % dégâts nanites, +8 % chance d\'effet', mods: [{ stat: 'typeDamage.nanites', add: 0.2 }, { stat: 'statusChance', add: 0.08 }] },
  { id: 'macrophages', name: 'Macrophages', tags: ['nanites', 'defense'], pack: 'nanites', description: '+15 % dégâts nanites, 1 % vol de vie', mods: [{ stat: 'typeDamage.nanites', add: 0.15 }, { stat: 'lifeSteal', add: 0.01 }] },
  { id: 'latent_swarm', name: 'Essaim latent', tags: ['nanites', 'drone'], pack: 'nanites', description: '+15 % dégâts nanites, +15 % dégâts alliés', mods: [{ stat: 'typeDamage.nanites', add: 0.15 }, { stat: 'allyDamagePct', add: 0.15 }] },

  { id: 'ballistic_eye', name: 'Œil balistique', tags: ['crit'], description: '+8 % chance de critique', mods: [{ stat: 'critChance', add: 0.08 }] },
  { id: 'precision_lens', name: 'Lentille de précision', tags: ['crit'], description: '+30 % dégâts critiques', mods: [{ stat: 'critDamage', add: 0.3 }] },
  { id: 'wired_reflexes', name: 'Réflexes câblés', tags: ['crit', 'speed'], description: '+5 % critique, +8 % vitesse', mods: [{ stat: 'critChance', add: 0.05 }, { stat: 'speed', mult: 1.08 }] },
  { id: 'probability_chip', name: 'Puce probabiliste', tags: ['crit'], description: '+25 chance, +3 % critique', mods: [{ stat: 'luck', add: 25 }, { stat: 'critChance', add: 0.03 }] },

  { id: 'command_relay', name: 'Relais de commande', tags: ['drone'], pack: 'drone', description: '+25 % dégâts alliés', mods: [{ stat: 'allyDamagePct', add: 0.25 }] },
  { id: 'drone_battery', name: 'Batterie de drone', tags: ['drone', 'defense'], pack: 'drone', description: '+15 % dégâts alliés, +15 bouclier', mods: [{ stat: 'allyDamagePct', add: 0.15 }, { stat: 'maxShield', add: 15 }] },
  { id: 'nanofabricator', name: 'Nano-fabricateur', tags: ['drone', 'nanites'], pack: 'drone', effect: 'auto_drone', description: 'Toutes les 12 s, assemble un drone allié (8 s)', mods: [] },

  { id: 'servomotors', name: 'Servomoteurs', tags: ['speed'], description: '+10 % vitesse', mods: [{ stat: 'speed', mult: 1.1 }] },
  { id: 'dash_thrusters', name: 'Propulseurs de dash', tags: ['speed'], description: '−0,2 s recharge du dash', mods: [{ stat: 'dashCooldown', add: -0.2 }] },
  { id: 'synthetic_adrenaline', name: 'Adrénaline synthétique', tags: ['speed', 'defense'], effect: 'dash_damage', description: 'Après un dash : +25 % dégâts pendant 1,5 s. +5 % vitesse', mods: [{ stat: 'speed', mult: 1.05 }] },

  { id: 'dermal_plates', name: 'Plaques dermiques', tags: ['defense'], description: '+15 armure', mods: [{ stat: 'armor', add: 15 }] },
  { id: 'shield_generator', name: 'Générateur de bouclier', tags: ['defense'], description: '+25 bouclier, −0,5 s délai de régénération', mods: [{ stat: 'maxShield', add: 25 }, { stat: 'shieldRegenDelay', add: -0.5 }] },
  { id: 'repair_kit', name: 'Kit de nano-réparation', tags: ['defense'], effect: 'room_heal', description: '+10 PV max, soigne 8 PV à chaque salle nettoyée', mods: [{ stat: 'maxHp', add: 10 }] },

  { id: 'rootkit', name: 'Rootkit', tags: ['hack'], description: '−20 % recharge des compétences', mods: [{ stat: 'skillCooldownPct', add: 0.2 }] },
  { id: 'overclock_battery', name: 'Batterie overclockée', tags: ['hack'], description: '+30 énergie max, +2 énergie/s', mods: [{ stat: 'maxEnergy', add: 30 }, { stat: 'energyRegen', add: 2 }] },
  { id: 'polymorphic_virus', name: 'Virus polymorphe', tags: ['hack', 'emp'], pack: 'hack', effect: 'kill_energy', description: 'Chaque élimination rend 4 énergie, +10 % EMP', mods: [{ stat: 'typeDamage.emp', add: 0.1 }] },
  { id: 'holo_decoy', name: 'Leurre holographique', tags: ['hack', 'speed'], pack: 'hack', description: '+25 % durée des compétences, +5 % vitesse', mods: [{ stat: 'skillDurationPct', add: 0.25 }, { stat: 'speed', mult: 1.05 }] },
  { id: 'trigger_daemon', name: 'Démon de gâchette', tags: ['hack', 'crit'], pack: 'hack', effect: 'crit_energy', description: 'Les critiques rendent 1 énergie, +10 % cadence', mods: [{ stat: 'fireRatePct', add: 0.1 }] },
];

export const IMPLANTS_BY_ID: Record<string, ImplantDef> = Object.fromEntries(IMPLANTS.map((i) => [i.id, i]));

export interface SynergyDef {
  tag: ImplantTag;
  name: string;
  description: string;
  mods: StatModifier[];
}

export const SYNERGIES: Record<ImplantTag, SynergyDef> = {
  plasma: { tag: 'plasma', name: 'Fusion', description: 'Les ennemis tués au plasma explosent (30 % des dégâts en zone).', mods: [] },
  emp: { tag: 'emp', name: 'Black-out', description: 'Boucliers ennemis −50 %, +25 % dégâts EMP.', mods: [{ stat: 'typeDamage.emp', add: 0.25 }] },
  thermal: { tag: 'thermal', name: 'Incendie', description: 'Les ennemis en feu propagent leur brûlure en mourant.', mods: [] },
  cryo: { tag: 'cryo', name: 'Zéro absolu', description: 'Les ennemis gelés subissent +50 % de dégâts et éclatent à leur mort.', mods: [] },
  nanites: { tag: 'nanites', name: 'Contagion', description: 'Portée de propagation ×2, charges de nanites illimitées.', mods: [] },
  crit: { tag: 'crit', name: 'Œil du faucon', description: '+15 % critique ; chaque critique rend 2 énergie.', mods: [{ stat: 'critChance', add: 0.15 }] },
  drone: { tag: 'drone', name: 'Escadrille', description: 'Un drone allié permanent vous accompagne.', mods: [] },
  speed: { tag: 'speed', name: 'Adrénaline', description: '+1 charge de dash ; le dash laisse une traînée électrique.', mods: [{ stat: 'dashCharges', add: 1 }] },
  defense: { tag: 'defense', name: 'Bastion', description: 'Le bouclier se régénère après 1,5 s, 50 % plus vite.', mods: [{ stat: 'shieldRegenDelay', mult: 0.5 }, { stat: 'shieldRegenRate', mult: 1.5 }] },
  hack: { tag: 'hack', name: 'Backdoor', description: '10 % des ennemis tués se relèvent comme alliés pendant 6 s.', mods: [] },
};
