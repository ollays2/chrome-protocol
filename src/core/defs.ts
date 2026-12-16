// Formes des fichiers de données (src/data). Ajouter une arme, un ennemi ou un implant
// revient à ajouter une entrée respectant ces interfaces.
import type { DamageType, Resistances } from './types';

export type WeaponBehavior =
  | 'projectile' // projectile simple
  | 'spread' // plusieurs plombs en cône
  | 'charge' // tir chargé perçant (railgun)
  | 'melee' // arc au corps à corps, combo
  | 'chain' // arc électrique qui saute de cible en cible
  | 'grenade' // projectile en cloche qui explose
  | 'stream' // flux continu à courte portée
  | 'drone'; // lance des drones autonomes

export interface WeaponDef {
  id: string;
  name: string;
  description: string;
  type: DamageType;
  behavior: WeaponBehavior;
  /** Dégâts par projectile / coup / tick. */
  damage: number;
  /** Tirs (ou ticks) par seconde. */
  fireRate: number;
  /** Taille du chargeur ou de la jauge (0 = illimité). */
  magazine: number;
  /** Rechargement ou refroidissement, en secondes. */
  reloadTime: number;
  projectileSpeed?: number;
  /** Dispersion totale en degrés. */
  spread?: number;
  pellets?: number;
  pierce?: number;
  range?: number;
  /** Chance de base d'appliquer le statut du type (0..1). */
  statusChance: number;
  /** Railgun : [charge minimale, charge maximale] en s et dégâts à pleine charge. */
  chargeTime?: [number, number];
  chargeDamageMax?: number;
  aoeRadius?: number;
  fuse?: number;
  chainTargets?: number;
  chainFalloff?: number;
  /** Arc du corps à corps en degrés. */
  arc?: number;
  comboFinisherMult?: number;
  droneMax?: number;
  droneDuration?: number;
  droneFireRate?: number;
  knockback?: number;
  /** Coût de déblocage à l'Arsenal (0 = disponible dès le départ). */
  unlockCost: number;
}

export type SkillId = 'deflector' | 'shockwave' | 'cloak' | 'overdrive' | 'hack' | 'turret';

export interface SkillDef {
  id: SkillId;
  name: string;
  description: string;
  energyCost: number;
  cooldown: number;
  duration?: number;
  damage?: number;
  radius?: number;
  unlockCost: number;
}

export type EnemyAi = 'swarmDrone' | 'soldier' | 'sniper' | 'kamikaze' | 'nanobot' | 'hacker' | 'mech' | 'boss';
export type EnemyCategory = 'robot' | 'organic' | 'mixed' | 'nano';

export interface EnemyDef {
  id: string;
  name: string;
  description: string;
  category: EnemyCategory;
  ai: EnemyAi;
  hp: number;
  speed: number;
  armor: number;
  /** Dégâts de base de l'attaque principale. */
  damage: number;
  /** Rayon de collision. */
  radius: number;
  resistances: Resistances;
  /** Coût dans le budget de génération des vagues. */
  cost: number;
  /** Secteur minimal d'apparition (1..4). */
  minSector: number;
  /** Nombre d'unités par apparition (groupes). */
  groupSize?: [number, number];
  credits: [number, number];
  color: number;
}
