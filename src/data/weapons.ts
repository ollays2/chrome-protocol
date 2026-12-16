// Armes du jeu. Équilibrage : modifier les valeurs ici suffit.
import type { WeaponDef } from '../core/defs';

export const WEAPONS: WeaponDef[] = [
  {
    id: 'laser_pistol', name: 'Pistolet laser', type: 'thermal', behavior: 'projectile',
    description: 'Fiable, précis, et légèrement brûlant. Le premier amour de tout Runner.',
    damage: 12, fireRate: 4, magazine: 12, reloadTime: 1.0, projectileSpeed: 900, spread: 2, statusChance: 0.1, unlockCost: 0,
  },
  {
    id: 'plasma_rifle', name: 'Fusil à plasma', type: 'plasma', behavior: 'projectile',
    description: 'Automatique. Fait fondre la chair, ignore poliment le métal.',
    damage: 9, fireRate: 8, magazine: 30, reloadTime: 1.6, projectileSpeed: 750, spread: 6, statusChance: 0, unlockCost: 0,
  },
  {
    id: 'flechette_shotgun', name: 'Shotgun à fléchettes', type: 'kinetic', behavior: 'spread',
    description: 'Sept fléchettes, un seul argument.',
    damage: 7, pellets: 7, fireRate: 1.2, magazine: 6, reloadTime: 1.8, projectileSpeed: 800, spread: 30, pierce: 1, range: 420, knockback: 120, statusChance: 0, unlockCost: 0,
  },
  {
    id: 'pulse_smg', name: 'SMG à impulsions', type: 'emp', behavior: 'projectile',
    description: 'Arrose les circuits. Les drones détestent ça.',
    damage: 5, fireRate: 14, magazine: 45, reloadTime: 1.5, projectileSpeed: 820, spread: 12, statusChance: 0.15, unlockCost: 0,
  },
  {
    id: 'monoblade', name: 'Lame monofilament', type: 'kinetic', behavior: 'melee',
    description: 'Un fil d\'un atome d\'épaisseur. Le troisième coup renvoie les projectiles.',
    damage: 28, fireRate: 3, magazine: 0, reloadTime: 0, range: 95, arc: 110, comboFinisherMult: 1.8, knockback: 180, statusChance: 0, unlockCost: 0,
  },
  {
    id: 'railgun', name: 'Railgun', type: 'kinetic', behavior: 'charge',
    description: 'Maintenir pour charger. Traverse tout, y compris les excuses.',
    damage: 60, chargeDamageMax: 150, chargeTime: [0.3, 1.2], fireRate: 0.8, magazine: 4, reloadTime: 2.0, pierce: 99, range: 1400, knockback: 200, statusChance: 0, unlockCost: 40,
  },
  {
    id: 'emp_launcher', name: 'Lance-grenades EMP', type: 'emp', behavior: 'grenade',
    description: 'Grenade en cloche. Explose à l\'impact ou après 0,8 s.',
    damage: 45, aoeRadius: 90, fuse: 0.8, fireRate: 1, magazine: 4, reloadTime: 2.2, projectileSpeed: 520, statusChance: 1, unlockCost: 45,
  },
  {
    id: 'arc_whip', name: 'Fouet à arc électrique', type: 'emp', behavior: 'chain',
    description: 'L\'arc saute jusqu\'à 4 cibles. Chaque saut perd 20 % de sa puissance.',
    damage: 18, fireRate: 2, magazine: 0, reloadTime: 0, range: 220, chainTargets: 4, chainFalloff: 0.2, statusChance: 0.3, unlockCost: 50,
  },
  {
    id: 'cryo_cannon', name: 'Canon cryo', type: 'cryo', behavior: 'stream',
    description: 'Flux glacial à courte portée. Ralentit, puis gèle.',
    damage: 4, fireRate: 10, magazine: 40, reloadTime: 1.6, range: 170, spread: 28, statusChance: 0.5, unlockCost: 50,
  },
  {
    id: 'drone_launcher', name: 'Lanceur de drones', type: 'nanites', behavior: 'drone',
    description: 'Déploie des drones qui tirent des nanites pendant 10 s (3 max).',
    damage: 6, fireRate: 0.7, magazine: 0, reloadTime: 0, droneMax: 3, droneDuration: 10, droneFireRate: 3, projectileSpeed: 700, statusChance: 0.5, unlockCost: 60,
  },
  {
    id: 'incinerator', name: 'Incinérateur', type: 'thermal', behavior: 'stream',
    description: 'Lance-flammes de nettoyage industriel. Brûlure garantie.',
    damage: 3, fireRate: 12, magazine: 50, reloadTime: 1.8, range: 190, spread: 34, statusChance: 1, unlockCost: 70,
  },
  {
    id: 'nanite_needler', name: 'Aiguilleur à nanites', type: 'nanites', behavior: 'projectile',
    description: 'Des aiguilles qui contaminent. Le poison se propage aux voisins.',
    damage: 10, fireRate: 3, magazine: 15, reloadTime: 1.4, projectileSpeed: 850, spread: 3, statusChance: 0.6, unlockCost: 70,
  },
];

export const WEAPONS_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export function getWeapon(id: string): WeaponDef {
  const w = WEAPONS_BY_ID[id];
  if (!w) throw new Error(`Arme inconnue : ${id}`);
  return w;
}
