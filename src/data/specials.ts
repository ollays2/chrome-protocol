// Effets uniques : un effet légendaire par arme, et des effets Prototype utilisables sur toute arme.

export interface SpecialDef {
  id: string;
  name: string;
  description: string;
  kind: 'legendary' | 'prototype';
  /** Arme concernée (effets légendaires). */
  weaponId?: string;
}

export const SPECIALS: SpecialDef[] = [
  { id: 'sunfire', kind: 'legendary', weaponId: 'laser_pistol', name: 'Soleil noir', description: 'Brûlure garantie, +1 ricochet.' },
  { id: 'meltdown', kind: 'legendary', weaponId: 'plasma_rifle', name: 'Fusion du cœur', description: 'Chaque 8e tir est une boule de plasma qui explose.' },
  { id: 'hailstorm', kind: 'legendary', weaponId: 'flechette_shotgun', name: 'Grêle d\'acier', description: '+4 fléchettes, perforation +1.' },
  { id: 'feedback', kind: 'legendary', weaponId: 'pulse_smg', name: 'Rétroaction', description: '+1 ricochet, +20 % de chance d\'effet.' },
  { id: 'severance', kind: 'legendary', weaponId: 'monoblade', name: 'Sécateur', description: 'Chaque coup projette une onde tranchante perçante.' },
  { id: 'overcharge', kind: 'legendary', weaponId: 'railgun', name: 'Surtension', description: 'Une charge complète provoque une explosion à l\'impact.' },
  { id: 'cluster', kind: 'legendary', weaponId: 'emp_launcher', name: 'Grappe', description: 'L\'explosion libère 3 sous-grenades.' },
  { id: 'storm', kind: 'legendary', weaponId: 'arc_whip', name: 'Tempête', description: '+3 sauts, l\'arc ne perd plus de puissance.' },
  { id: 'shatter', kind: 'legendary', weaponId: 'cryo_cannon', name: 'Éclat glacé', description: 'Les ennemis gelés tués explosent en éclats de glace.' },
  { id: 'hive', kind: 'legendary', weaponId: 'drone_launcher', name: 'Ruche', description: '+2 drones maximum, +5 s de durée.' },
  { id: 'napalm', kind: 'legendary', weaponId: 'incinerator', name: 'Napalm', description: '+50 % de portée, flux plus dense.' },
  { id: 'plague', kind: 'legendary', weaponId: 'nanite_needler', name: 'Peste grise', description: 'Perforation +2, contamination garantie.' },

  { id: 'singularity', kind: 'prototype', name: 'Singularité', description: 'Les éliminations créent un mini trou noir qui aspire et broie.' },
  { id: 'echo', kind: 'prototype', name: 'Écho quantique', description: '25 % de chance qu\'un tir se répète 0,12 s plus tard.' },
  { id: 'glitch_rounds', kind: 'prototype', name: 'Munitions glitchées', description: '15 % de chance d\'infliger ×2 dégâts d\'un type aléatoire.' },
  { id: 'phase', kind: 'prototype', name: 'Déphasage', description: 'Les projectiles traversent les murs.' },
  { id: 'vampiric', kind: 'prototype', name: 'Noyau vampire', description: 'Chaque élimination rend 3 PV.' },
  { id: 'chain_reaction', kind: 'prototype', name: 'Réaction en chaîne', description: 'Les ennemis tués explosent (25 % de leurs PV max).' },
];

export const SPECIALS_BY_ID: Record<string, SpecialDef> = Object.fromEntries(SPECIALS.map((s) => [s.id, s]));
