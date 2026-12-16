// Projectile générique (joueur, alliés, ennemis). Recyclé via un groupe Phaser.
import Phaser from 'phaser';
import type { EnemyHit, HitSpec, Team } from '../systems/World';
import type { Enemy } from './Enemy';

export type ProjectileKind = 'bullet' | 'grenade' | 'missile' | 'needle';

export interface ProjectileConfig {
  team: Team;
  texture: string;
  x: number;
  y: number;
  angle: number;
  speed: number;
  /** Distance maximale avant disparition. */
  range?: number;
  hit?: HitSpec;
  enemyHit?: EnemyHit;
  pierce?: number;
  ricochet?: number;
  kind?: ProjectileKind;
  /** Grenade : délai avant explosion et rayon. */
  fuse?: number;
  aoe?: number;
  color: number;
  scale?: number;
  /** Missile : cible au sol (x, y) vers laquelle il se dirige. */
  targetX?: number;
  targetY?: number;
  turnRate?: number;
  /** Déclenché quand le projectile explose ou expire (grenades, missiles). */
  onExpire?: (p: Projectile) => void;
  trail?: boolean;
}

export class Projectile extends Phaser.Physics.Arcade.Image {
  team: Team = 'player';
  hit?: HitSpec;
  enemyHit?: EnemyHit;
  pierceLeft = 0;
  ricochetLeft = 0;
  kind: ProjectileKind = 'bullet';
  hitSet = new Set<Enemy>();
  traveled = 0;
  range = 1200;
  fuse = 0;
  aoe = 0;
  color = 0xffffff;
  speed = 0;
  targetX = 0;
  targetY = 0;
  turnRate = 0;
  trail = true;
  onExpire?: (p: Projectile) => void;
  /** Évite qu'un projectile renvoyé soit renvoyé à nouveau dans la même frame. */
  reflected = false;
  /** Traverse les murs (effet Prototype « Déphasage »). */
  phase = false;

  fire(c: ProjectileConfig): this {
    this.setTexture(c.texture);
    this.enableBody(true, c.x, c.y, true, true);
    this.setActive(true).setVisible(true);
    this.team = c.team;
    this.hit = c.hit;
    this.enemyHit = c.enemyHit;
    this.pierceLeft = c.pierce ?? 0;
    this.ricochetLeft = c.ricochet ?? 0;
    this.kind = c.kind ?? 'bullet';
    this.hitSet.clear();
    this.traveled = 0;
    this.range = c.range ?? 1200;
    this.fuse = c.fuse ?? 0;
    this.aoe = c.aoe ?? 0;
    this.color = c.color;
    this.speed = c.speed;
    this.targetX = c.targetX ?? 0;
    this.targetY = c.targetY ?? 0;
    this.turnRate = c.turnRate ?? 0;
    this.onExpire = c.onExpire;
    this.trail = c.trail ?? true;
    this.reflected = false;
    this.phase = c.hit?.weapon?.special === 'phase';
    this.setScale(c.scale ?? 1);
    this.setBlendMode(Phaser.BlendModes.ADD);
    this.setDepth(c.team === 'enemy' ? 9 : 8);
    this.setRotation(c.angle);
    const body = this.body as Phaser.Physics.Arcade.Body;
    const r = Math.max(3, Math.min(this.width, this.height) * 0.3 * (c.scale ?? 1));
    body.setCircle(r, this.width / 2 - r, this.height / 2 - r);
    body.setAllowGravity(false);
    this.setVelocity(Math.cos(c.angle) * c.speed, Math.sin(c.angle) * c.speed);
    return this;
  }

  /** Renvoie le projectile vers l'autre camp (bouclier de déviation, lame). */
  reflect(newTeam: Team, angle: number, hit: HitSpec): void {
    this.team = newTeam;
    this.hit = hit;
    this.enemyHit = undefined;
    this.hitSet.clear();
    this.traveled = 0;
    this.reflected = true;
    this.setRotation(angle);
    this.setVelocity(Math.cos(angle) * this.speed * 1.2, Math.sin(angle) * this.speed * 1.2);
  }

  kill(): void {
    this.disableBody(true, true);
    this.setActive(false).setVisible(false);
  }

  /** Mise à jour manuelle (dt en s). Renvoie false si le projectile a expiré. */
  step(dt: number): boolean {
    if (!this.active) return false;
    const body = this.body as Phaser.Physics.Arcade.Body;
    const v = body.velocity.length();
    this.traveled += v * dt;
    if (this.kind === 'missile' && this.turnRate > 0) {
      const desired = Math.atan2(this.targetY - this.y, this.targetX - this.x);
      const cur = Math.atan2(body.velocity.y, body.velocity.x);
      const next = Phaser.Math.Angle.RotateTo(cur, desired, this.turnRate * dt);
      this.setVelocity(Math.cos(next) * this.speed, Math.sin(next) * this.speed);
      this.setRotation(next);
      if (Phaser.Math.Distance.Between(this.x, this.y, this.targetX, this.targetY) < 14) {
        this.expire();
        return false;
      }
    } else if (this.kind === 'grenade') {
      this.setRotation(this.rotation + dt * 10);
      body.velocity.scale(Math.pow(0.25, dt));
    }
    if (this.fuse > 0) {
      this.fuse -= dt;
      if (this.fuse <= 0) {
        this.expire();
        return false;
      }
    }
    if (this.traveled > this.range) {
      this.expire();
      return false;
    }
    return true;
  }

  expire(): void {
    if (!this.active) return;
    const cb = this.onExpire;
    this.onExpire = undefined;
    cb?.(this);
    this.kill();
  }
}
