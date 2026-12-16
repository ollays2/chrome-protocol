// Alliés du joueur : drones (lanceur de drones, synergie Escadrille) et tourelle déployable.
import Phaser from 'phaser';
import { DAMAGE_COLORS, PALETTE } from '../../theme';
import type { DamageType } from '../../core/types';
import type { WeaponStats } from '../../core/loot/weaponStats';
import type { Updatable, World } from '../systems/World';

/** Drone allié qui suit le joueur et tire sur l'ennemi le plus proche. */
export class AllyDrone implements Updatable {
  sprite: Phaser.GameObjects.Image;
  private orbit: number;
  private cd = 0.3;
  alive = true;

  constructor(
    private w: World,
    public life: number,
    private damage: number,
    private type: DamageType,
    private fireRate: number,
    private statusChance: number,
    private source: string,
    private weapon?: WeaponStats,
    private orbitRadius = 46,
  ) {
    this.orbit = w.rng.range(0, Math.PI * 2);
    this.sprite = w.stage.add.image(w.player.x, w.player.y, 'enemy_security_drone').setTint(PALETTE.green).setScale(0.75).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    w.fx.ring(w.player.x, w.player.y, 30, PALETTE.green, 250);
  }

  update(dt: number): boolean {
    const w = this.w;
    if (!this.alive) return false;
    if (Number.isFinite(this.life)) this.life -= dt;
    if (this.life <= 0 || w.player.dead) {
      this.destroy();
      return false;
    }
    this.orbit += dt * 2.2;
    const tx = w.player.x + Math.cos(this.orbit) * this.orbitRadius;
    const ty = w.player.y + Math.sin(this.orbit) * this.orbitRadius;
    this.sprite.x += (tx - this.sprite.x) * Math.min(1, dt * 8);
    this.sprite.y += (ty - this.sprite.y) * Math.min(1, dt * 8);
    this.sprite.rotation += dt * 5;
    if (this.life < 2) this.sprite.setAlpha(Math.floor(this.life * 8) % 2 === 0 ? 0.3 : 1);
    this.cd -= dt;
    if (this.cd <= 0) {
      const target = w.nearestHostile(this.sprite.x, this.sprite.y, 'player', 480);
      if (target && w.hasLineOfSight(this.sprite.x, this.sprite.y, target.x, target.y)) {
        const a = Math.atan2(target.y - this.sprite.y, target.x - this.sprite.x);
        w.spawnProjectile({
          team: 'player',
          texture: `bullet_${this.type}`,
          x: this.sprite.x,
          y: this.sprite.y,
          angle: a,
          speed: 700,
          range: 600,
          scale: 0.7,
          color: DAMAGE_COLORS[this.type],
          hit: { baseDamage: this.damage, type: this.type, statusChance: this.statusChance, source: this.source, weapon: this.weapon, ally: true },
        });
        this.cd = 1 / this.fireRate;
      } else this.cd = 0.15;
    }
    return true;
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    this.w.fx.burst(this.sprite.x, this.sprite.y, PALETTE.green, 6);
    this.sprite.destroy();
  }
}

/** Tourelle déployable : leurre pour les ennemis, tire 5 fois/s. */
export class Turret implements Updatable {
  base: Phaser.GameObjects.Image;
  gun: Phaser.GameObjects.Image;
  hp = 80;
  alive = true;
  private cd = 0;
  x: number;
  y: number;

  constructor(private w: World, x: number, y: number, public life: number, private damage: number) {
    this.x = x;
    this.y = y;
    this.base = w.stage.add.image(x, y, 'enemy_hacker').setTint(PALETTE.green).setDepth(5);
    this.gun = w.stage.add.image(x, y, 'enemy_sniper').setTint(PALETTE.green).setScale(0.7).setDepth(6);
    w.fx.ring(x, y, 60, PALETTE.green);
    w.player.decoys.push(this);
  }

  takeHit(d: number): void {
    this.hp -= d;
    this.w.fx.burst(this.x, this.y, PALETTE.green, 3);
    if (this.hp <= 0) this.life = 0;
  }

  update(dt: number): boolean {
    if (!this.alive) return false;
    this.life -= dt;
    if (this.life <= 0) {
      this.destroy();
      return false;
    }
    const w = this.w;
    this.cd -= dt;
    const target = w.nearestHostile(this.x, this.y, 'player', 520);
    if (target) {
      const a = Math.atan2(target.y - this.y, target.x - this.x);
      this.gun.rotation = Phaser.Math.Angle.RotateTo(this.gun.rotation, a, dt * 12);
      if (this.cd <= 0 && w.hasLineOfSight(this.x, this.y, target.x, target.y)) {
        this.cd = 0.2;
        w.spawnProjectile({
          team: 'player',
          texture: 'bullet_kinetic',
          x: this.x + Math.cos(this.gun.rotation) * 20,
          y: this.y + Math.sin(this.gun.rotation) * 20,
          angle: this.gun.rotation + w.rng.range(-0.05, 0.05),
          speed: 850,
          range: 650,
          color: PALETTE.green,
          hit: { baseDamage: this.damage, type: 'kinetic', statusChance: 0, source: 'turret', ally: true },
        });
        w.sfx.play('shoot', { vol: 0.25, pitch: 1.6 });
      }
    }
    if (this.life < 2) this.base.setAlpha(Math.floor(this.life * 8) % 2 === 0 ? 0.3 : 1);
    return true;
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    this.w.fx.burst(this.x, this.y, PALETTE.green, 12);
    this.base.destroy();
    this.gun.destroy();
    const i = this.w.player.decoys.indexOf(this);
    if (i >= 0) this.w.player.decoys.splice(i, 1);
  }
}
