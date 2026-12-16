// Gestion d'une arme équipée : cadence, chargeur, rechargement, charge, combo.
import type { WeaponDef } from '../../core/defs';
import type { WeaponItem } from '../../core/loot/items';
import { computeWeaponStats, type WeaponStats } from '../../core/loot/weaponStats';
import { getWeapon } from '../../data/weapons';
import type { HitSpec, World } from '../systems/World';
import type { Player } from '../entities/Player';
import { BEHAVIORS } from './behaviors';

export interface FireContext {
  world: World;
  player: Player;
  wc: WeaponController;
  angle: number;
  x: number;
  y: number;
}

export class WeaponController {
  def: WeaponDef;
  stats: WeaponStats;
  ammo: number;
  reloadLeft = 0;
  cooldown = 0;
  /** Temps de charge accumulé (railgun). */
  charge = 0;
  combo = 0;
  comboTimer = 0;
  idleTime = 0;
  activeDrones = 0;
  /** Vrai quand l'arme vient de tirer (pour le HUD/recul). */
  justFired = false;

  constructor(public item: WeaponItem) {
    this.def = getWeapon(item.defId);
    this.stats = computeWeaponStats(this.def, item);
    this.ammo = this.stats.magazine;
  }

  /** Recalcule les statistiques après une amélioration ou une relance d'affixe. */
  refresh(): void {
    const ratio = this.stats.magazine > 0 ? this.ammo / this.stats.magazine : 1;
    this.stats = computeWeaponStats(this.def, this.item);
    this.ammo = Math.round(this.stats.magazine * ratio);
  }

  get usesAmmo(): boolean {
    return this.stats.magazine > 0;
  }

  get isCharging(): boolean {
    return this.def.behavior === 'charge' && this.charge > 0;
  }

  chargeRatio(): number {
    const [min, max] = this.def.chargeTime ?? [0, 1];
    return Math.max(0, Math.min(1, (this.charge - min) / Math.max(0.01, max - min)));
  }

  fireInterval(player: Player): number {
    const rate = this.stats.fireRate * (1 + player.stats.fireRatePct) * (player.overdriveTimer > 0 ? 2 : 1);
    return 1 / Math.max(0.1, rate);
  }

  reloadTime(player: Player): number {
    return this.stats.reloadTime * Math.max(0.2, 1 - player.stats.reloadPct);
  }

  startReload(player: Player, world: World): void {
    if (!this.usesAmmo || this.reloadLeft > 0 || this.ammo >= this.stats.magazine) return;
    this.reloadLeft = this.reloadTime(player);
    this.charge = 0;
    if (this.def.behavior !== 'stream') world.sfx.play('reload', { vol: 0.6 });
  }

  /** Spécification de coup de base pour cette arme. */
  makeHit(extra: Partial<HitSpec> = {}): HitSpec {
    return {
      baseDamage: this.stats.damage,
      type: this.stats.type,
      statusChance: this.stats.statusChance,
      source: this.def.id,
      weapon: this.stats,
      knockback: this.def.knockback,
      ...extra,
    };
  }

  update(dt: number, held: boolean, world: World, player: Player): void {
    this.justFired = false;
    this.cooldown = Math.max(-0.05, this.cooldown - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.reloadLeft > 0) {
      this.reloadLeft -= dt;
      if (this.reloadLeft <= 0) {
        this.reloadLeft = 0;
        this.ammo = this.stats.magazine;
      }
      return;
    }
    if (!held) {
      this.idleTime += dt;
      // Rechargement automatique après 1,5 s sans tirer
      if (this.idleTime > 1.5 && this.usesAmmo && this.ammo < this.stats.magazine) this.startReload(player, world);
    } else this.idleTime = 0;

    const behavior = BEHAVIORS[this.def.behavior];
    const ctx = (): FireContext => ({
      world,
      player,
      wc: this,
      angle: player.aimAngle,
      x: player.x + Math.cos(player.aimAngle) * 22,
      y: player.y + Math.sin(player.aimAngle) * 22,
    });

    if (this.def.behavior === 'charge') {
      const [min, max] = this.def.chargeTime ?? [0.3, 1.2];
      if (held && this.cooldown <= 0 && player.canFire) {
        if (this.charge === 0) world.sfx.play('charge', { vol: 0.8 });
        this.charge = Math.min(max, this.charge + dt);
      } else if (!held && this.charge > 0) {
        if (this.charge >= min) {
          behavior.fire(ctx());
          this.afterShot(player, world);
        }
        this.charge = 0;
      }
      return;
    }

    if (held && this.cooldown <= 0 && player.canFire) {
      if (this.usesAmmo && this.ammo <= 0) {
        this.startReload(player, world);
        return;
      }
      behavior.fire(ctx());
      this.afterShot(player, world);
    }
  }

  private afterShot(player: Player, world: World): void {
    this.cooldown = Math.max(0, this.cooldown) + this.fireInterval(player);
    this.justFired = true;
    if (this.usesAmmo) {
      this.ammo--;
      if (this.ammo <= 0) this.startReload(player, world);
    }
    player.onWeaponFired(this);
    world.bus.emit('weaponFired', this);
  }
}
