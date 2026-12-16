// Contrat entre la scène de combat et les entités (joueur, ennemis, armes, compétences).
import type Phaser from 'phaser';
import type { DamageType } from '../../core/types';
import type { WeaponStats } from '../../core/loot/weaponStats';
import type { Rng } from '../../core/rng';
import type { Fx } from '../fx/Fx';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { Sfx } from '../audio/Sfx';
import type { Projectile, ProjectileConfig } from '../entities/Projectile';

export type Team = 'player' | 'enemy';

/** Description d'un coup porté par le joueur ou ses alliés. */
export interface HitSpec {
  baseDamage: number;
  type: DamageType;
  /** Chance d'appliquer le statut du type. */
  statusChance: number;
  /** Identifiant de la source (arme, compétence) pour les statistiques. */
  source: string;
  weapon?: WeaponStats;
  multipliers?: number[];
  forceCrit?: boolean;
  canCrit?: boolean;
  knockback?: number;
  dirX?: number;
  dirY?: number;
  cryoStacks?: number;
  isDot?: boolean;
  /** Coup d'un allié (drone, tourelle) : bénéficie du bonus de dégâts alliés. */
  ally?: boolean;
  /** Ne déclenche pas d'effets de « à l'impact » (évite les boucles). */
  noProc?: boolean;
}

/** Coup porté au joueur. */
export interface EnemyHit {
  damage: number;
  source: string;
  type?: DamageType;
  /** Dégâts physiques bruts ignorant le bouclier de déviation. */
  unblockable?: boolean;
}

export interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Objet mis à jour chaque frame par la scène ; renvoie false pour être retiré. */
export interface Updatable {
  update(dt: number): boolean;
  destroy?(): void;
}

/** Événements de combat (écoutés par les implants, synergies, statistiques). */
export type CombatEvent = 'enemyHit' | 'enemyKilled' | 'playerHit' | 'playerDash' | 'skillUsed' | 'roomCleared' | 'shieldBroken';

export interface World {
  stage: Phaser.Scene;
  player: Player;
  enemies: Enemy[];
  rng: Rng;
  fx: Fx;
  sfx: Sfx;
  /** Graphics effacé à chaque frame pour les signaux d'attaque. */
  telegraph: Phaser.GameObjects.Graphics;
  /** Temps écoulé dans la salle (s). */
  now: number;
  sector: number;
  bounds: Phaser.Geom.Rectangle;

  damageEnemy(enemy: Enemy, hit: HitSpec): number;
  damagePlayer(hit: EnemyHit): void;
  /** Explosion de zone. `team` = camp qui l'a provoquée (elle touche l'autre camp). */
  explode(x: number, y: number, radius: number, team: Team, hit: HitSpec | EnemyHit, color: number): void;
  hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean;
  /** Direction de navigation (champ de flux) vers le joueur depuis un point. */
  flowDirection(x: number, y: number): { x: number; y: number } | null;
  spawnEnemy(defId: string, x: number, y: number, opts?: { elite?: string[]; boss?: boolean; noReward?: boolean }): Enemy;
  /** Ennemis hostiles au camp donné (pour cibler). */
  hostilesOf(team: Team): Enemy[];
  nearestHostile(x: number, y: number, team: Team, maxDist?: number, exclude?: Set<Enemy>): Enemy | null;
  isWalkable(x: number, y: number): boolean;
  spawnProjectile(cfg: ProjectileConfig): Projectile;
  /** Projectiles actifs d'un camp. */
  projectilesOf(team: Team): Projectile[];
  addUpdatable(u: Updatable): void;
  bus: Phaser.Events.EventEmitter;
  /** Dégâts des alliés (drones, tourelle) : multiplicateur global du joueur. */
  playerDamageBonus(type: DamageType): number;
}
