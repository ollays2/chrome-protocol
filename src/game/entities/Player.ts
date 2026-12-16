// Le Runner : déplacement, dash, visée, armes, compétence, bouclier et énergie.
import Phaser from 'phaser';
import type { PlayerStats } from '../../core/types';
import { PALETTE } from '../../theme';
import type { InputSnapshot } from '../input/InputManager';
import type { World } from '../systems/World';
import { WeaponController } from '../weapons/WeaponController';
import type { SkillController } from '../skills/SkillController';
import type { AllyDrone } from './Ally';

export const PLAYER_RADIUS = 13;
const DASH_DURATION = 0.16;
const DASH_SPEED_MULT = 3.8;
const DASH_INVULN = 0.2;

export interface Decoy {
  x: number;
  y: number;
  takeHit(d: number): void;
}

export class Player extends Phaser.Physics.Arcade.Image {
  stats!: PlayerStats;
  hp = 100;
  shield = 50;
  energy = 100;
  weapons: (WeaponController | null)[] = [null, null];
  skill: SkillController | null = null;
  dead = false;
  invuln = 0;
  dashTime = 0;
  dashCharges = 1;
  dashRecharge = 0;
  private dashDir = { x: 1, y: 0 };
  lastHitAt = -99;
  aimAngle = 0;
  aimWorldX = 0;
  aimWorldY = 0;
  private kb = { x: 0, y: 0 };
  cloakTimer = 0;
  deflectTimer = 0;
  overdriveTimer = 0;
  skillLock = 0;
  forceCritNext = false;
  decoys: Decoy[] = [];
  weaponDrones: AllyDrone[] = [];
  /** Multiplicateurs issus des statistiques (implants). */
  get skillCooldownMult(): number {
    return 1 - this.stats.skillCooldownPct;
  }
  get skillDurationMult(): number {
    return 1 + this.stats.skillDurationPct;
  }
  skillRadiusMult = 1;
  /** Résurrection disponible (utilitaire méta). */
  revives = 0;
  private shadow!: Phaser.GameObjects.Image;
  private aura!: Phaser.GameObjects.Image;
  private deflectRing!: Phaser.GameObjects.Image;
  private recoilKick = 0;
  private time = 0;
  private trailTimer = 0;

  init(stats: PlayerStats): this {
    this.stats = stats;
    this.hp = stats.maxHp;
    this.shield = stats.maxShield;
    this.energy = stats.maxEnergy;
    this.dashCharges = stats.dashCharges;
    this.setDepth(10);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(PLAYER_RADIUS, this.width / 2 - PLAYER_RADIUS, this.height / 2 - PLAYER_RADIUS);
    body.setCollideWorldBounds(true);
    this.shadow = this.scene.add.image(this.x, this.y, 'player_shadow').setDepth(2);
    this.aura = this.scene.add.image(this.x, this.y, 'glow').setTint(PALETTE.cyan).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.25).setScale(0.8).setDepth(3);
    this.deflectRing = this.scene.add.image(this.x, this.y, 'ring').setTint(PALETTE.cyan).setBlendMode(Phaser.BlendModes.ADD).setScale(0.6).setDepth(11).setVisible(false);
    return this;
  }

  /** Applique de nouvelles statistiques en conservant les ratios de PV/bouclier. */
  applyStats(stats: PlayerStats): void {
    const hpRatio = this.hp / Math.max(1, this.stats.maxHp);
    const shRatio = this.shield / Math.max(1, this.stats.maxShield);
    this.stats = stats;
    this.hp = Math.min(stats.maxHp, Math.max(1, Math.round(stats.maxHp * hpRatio)));
    this.shield = Math.min(stats.maxShield, stats.maxShield * shRatio);
    this.energy = Math.min(this.energy, stats.maxEnergy);
    this.dashCharges = Math.min(this.dashCharges, stats.dashCharges);
  }

  get cloaked(): boolean {
    return this.cloakTimer > 0;
  }

  get canFire(): boolean {
    return !this.dead && this.dashTime <= 0;
  }

  get isDashing(): boolean {
    return this.dashTime > 0;
  }

  get isInvulnerable(): boolean {
    return this.invuln > 0 || this.dashTime > 0;
  }

  lockSkill(seconds: number): void {
    this.skillLock = Math.max(this.skillLock, seconds);
  }

  knockback(vx: number, vy: number): void {
    this.kb.x += vx;
    this.kb.y += vy;
  }

  recoil(amount: number): void {
    this.recoilKick = Math.min(12, this.recoilKick + amount);
  }

  /** Petit élan vers l'avant (corps à corps). */
  lunge(angle: number, force: number): void {
    this.knockback(Math.cos(angle) * force, Math.sin(angle) * force);
  }

  onWeaponFired(_wc: WeaponController): void {
    // Tirer révèle le joueur camouflé
    if (this.cloakTimer > 0) this.cloakTimer = Math.min(this.cloakTimer, 0.05);
  }

  heal(amount: number, world?: World): number {
    const amt = Math.round(amount * (1 + this.stats.healingPct));
    const before = this.hp;
    this.hp = Math.min(this.stats.maxHp, this.hp + amt);
    const gained = this.hp - before;
    if (gained > 0 && world) world.fx.floatText(this.x, this.y - 26, `+${gained}`, PALETTE.green, 14);
    return gained;
  }

  update(input: InputSnapshot, dt: number, world: World): void {
    this.time += dt;
    if (this.dead) {
      this.setVelocity(0, 0);
      return;
    }
    const s = this.stats;
    this.invuln = Math.max(0, this.invuln - dt);
    this.cloakTimer = Math.max(0, this.cloakTimer - dt);
    this.deflectTimer = Math.max(0, this.deflectTimer - dt);
    this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    this.skillLock = Math.max(0, this.skillLock - dt);
    this.recoilKick *= Math.pow(0.001, dt);

    // Visée
    this.aimAngle = Math.atan2(input.aimY, input.aimX);
    this.aimWorldX = input.aimWorldX;
    this.aimWorldY = input.aimWorldY;
    this.setRotation(this.aimAngle);

    // Dash (charges qui se rechargent)
    if (this.dashCharges < s.dashCharges) {
      this.dashRecharge -= dt;
      if (this.dashRecharge <= 0) {
        this.dashCharges++;
        this.dashRecharge = s.dashCooldown;
      }
    }
    if (input.dashPressed && this.dashCharges > 0 && this.dashTime <= 0) {
      const mx = input.moveX || 0;
      const my = input.moveY || 0;
      const l = Math.hypot(mx, my);
      this.dashDir = l > 0.1 ? { x: mx / l, y: my / l } : { x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) };
      this.dashTime = DASH_DURATION;
      this.invuln = Math.max(this.invuln, DASH_INVULN);
      if (this.dashCharges === s.dashCharges) this.dashRecharge = s.dashCooldown;
      this.dashCharges--;
      world.sfx.play('dash');
      world.fx.burst(this.x, this.y, PALETTE.cyan, 8, 0.5);
      world.bus.emit('playerDash', this);
    }

    // Déplacement
    const charging = this.weapons.some((w) => w?.isCharging);
    if (this.dashTime > 0) {
      this.dashTime -= dt;
      const sp = s.speed * DASH_SPEED_MULT;
      this.setVelocity(this.dashDir.x * sp, this.dashDir.y * sp);
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.02;
        const ghost = this.scene.add.image(this.x, this.y, 'player').setRotation(this.rotation).setTint(PALETTE.magenta).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(9);
        this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
      }
    } else {
      const sp = s.speed * (charging ? 0.55 : 1);
      this.setVelocity(input.moveX * sp + this.kb.x, input.moveY * sp + this.kb.y);
    }
    this.kb.x *= Math.pow(0.0005, dt);
    this.kb.y *= Math.pow(0.0005, dt);

    // Armes
    if (input.swapPressed && this.weapons[1]) {
      this.weapons = [this.weapons[1], this.weapons[0]];
      world.sfx.play('reload');
    }
    this.weapons[0]?.update(dt, input.firePrimary, world, this);
    this.weapons[1]?.update(dt, input.fireSecondary, world, this);

    // Compétence
    this.skill?.update(dt);
    if (input.skillPressed && this.skill) this.skill.tryActivate(world, this);

    // Régénération
    if (world.now - this.lastHitAt >= s.shieldRegenDelay && this.shield < s.maxShield) {
      this.shield = Math.min(s.maxShield, this.shield + s.shieldRegenRate * dt);
    }
    this.energy = Math.min(s.maxEnergy, this.energy + s.energyRegen * dt);

    this.updateVisuals(world);
  }

  private updateVisuals(world: World): void {
    this.shadow.setPosition(this.x, this.y);
    this.aura.setPosition(this.x, this.y);
    const kick = this.recoilKick;
    this.setDisplayOrigin(this.width / 2 + kick * 0.6, this.height / 2);
    let alpha = 1;
    if (this.cloaked) alpha = 0.22 + Math.sin(this.time * 20) * 0.05;
    else if (this.invuln > 0 && this.dashTime <= 0) alpha = Math.floor(this.time * 20) % 2 === 0 ? 0.4 : 1;
    this.setAlpha(alpha);
    this.aura.setAlpha(this.cloaked ? 0.05 : this.overdriveTimer > 0 ? 0.5 : 0.22);
    this.aura.setTint(this.overdriveTimer > 0 ? PALETTE.yellow : PALETTE.cyan);
    this.deflectRing.setVisible(this.deflectTimer > 0).setPosition(this.x, this.y).setRotation(this.time * 4);
    this.deflectRing.setAlpha(0.5 + Math.sin(this.time * 25) * 0.3);
    void world;
  }

  setDeadVisual(): void {
    this.shadow.setVisible(false);
    this.aura.setVisible(false);
    this.deflectRing.setVisible(false);
  }

  /** Réarme le joueur après une résurrection. */
  revive(): void {
    this.dead = false;
    this.hp = Math.round(this.stats.maxHp * 0.5);
    this.shield = this.stats.maxShield;
    this.invuln = 2;
    this.setVisible(true).setAlpha(1);
    this.shadow.setVisible(true);
    this.aura.setVisible(true);
  }

  cleanup(): void {
    this.shadow.destroy();
    this.aura.destroy();
    this.deflectRing.destroy();
  }
}
