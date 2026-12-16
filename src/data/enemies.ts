// Ennemis : statistiques de base (secteur 1). La mise à l'échelle par secteur est dans sectors.ts.
import type { EnemyDef } from '../core/defs';
import { BOSSES_BY_ID } from './bosses';

export const ENEMIES: EnemyDef[] = [
  {
    id: 'security_drone', name: 'Drone de sécurité', category: 'robot', ai: 'swarmDrone',
    description: 'Rapide, fragile, jamais seul. Une mouche avec un permis de port d\'arme.',
    hp: 18, speed: 260, armor: 0, damage: 6, radius: 12, cost: 1, minSector: 1, groupSize: [3, 5],
    resistances: { plasma: 0.25, emp: -0.75, nanites: 0.25 }, credits: [1, 3], color: 0x00f0ff,
  },
  {
    id: 'cyborg_soldier', name: 'Soldat cyborg', category: 'mixed', ai: 'soldier',
    description: 'Rafales de trois balles. Il connaît la valeur d\'un bon muret.',
    hp: 60, speed: 140, armor: 10, damage: 8, radius: 16, cost: 3, minSector: 1,
    resistances: { plasma: -0.3, emp: -0.25, nanites: -0.25 }, credits: [3, 6], color: 0xff8a1f,
  },
  {
    id: 'sniper', name: 'Sniper à camouflage', category: 'organic', ai: 'sniper',
    description: 'Invisible jusqu\'à ce que son laser vous trouve. Ce qui est déjà trop tard, en théorie.',
    hp: 45, speed: 120, armor: 0, damage: 35, radius: 15, cost: 4, minSector: 1,
    resistances: { plasma: -0.5, cryo: -0.25 }, credits: [4, 7], color: 0xb05cff,
  },
  {
    id: 'kamikaze', name: 'Unité kamikaze', category: 'robot', ai: 'kamikaze',
    description: 'Sa carrière dure environ quatre secondes. Elle compte bien les rendre mémorables.',
    hp: 30, speed: 300, armor: 0, damage: 40, radius: 14, cost: 2, minSector: 1,
    resistances: { emp: -0.5, thermal: -0.25 }, credits: [2, 4], color: 0xff3b3b,
  },
  {
    id: 'nanobot_swarm', name: 'Essaim de nanobots', category: 'nano', ai: 'nanobot',
    description: 'Douze nanobots qui se reforment tant qu\'il en reste un. Exterminez-les d\'un coup.',
    hp: 8, speed: 200, armor: 0, damage: 4, radius: 7, cost: 4, minSector: 2, groupSize: [12, 12],
    resistances: { kinetic: 0.5, emp: -1, thermal: -0.5, nanites: 0.9 }, credits: [0, 1], color: 0x7dff4a,
  },
  {
    id: 'hacker', name: 'Hacker', category: 'organic', ai: 'hacker',
    description: 'Garde ses distances et coupe vos compétences. Mot de passe : « password ».',
    hp: 50, speed: 160, armor: 0, damage: 0, radius: 15, cost: 4, minSector: 2,
    resistances: { plasma: -0.5, emp: 0.25 }, credits: [4, 8], color: 0xff2bd6,
  },
  {
    id: 'heavy_mech', name: 'Mech lourd', category: 'robot', ai: 'mech',
    description: 'Lent, blindé, charge en ligne droite et lance des missiles. Visez les jointures.',
    hp: 400, speed: 80, armor: 40, damage: 30, radius: 30, cost: 10, minSector: 2,
    resistances: { kinetic: 0.4, plasma: 0.25, emp: -0.6, nanites: 0.25 }, credits: [12, 20], color: 0xffe14d,
  },
];

export const ENEMIES_BY_ID: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

export function getEnemy(id: string): EnemyDef {
  const e = ENEMIES_BY_ID[id] ?? BOSSES_BY_ID[id];
  if (!e) throw new Error(`Ennemi inconnu : ${id}`);
  return e;
}
