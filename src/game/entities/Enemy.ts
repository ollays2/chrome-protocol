// Ennemi générique : statistiques, statuts, élites, camp (piratable). Le comportement est dans ai/.
import Phaser from 'phaser';
import type { EnemyDef } from '../../core/defs';
import type { Resistances } from '../../core/types';
import { createStatusState, speedMultiplier, type StatusState } from '../../core/combat/status';
import { ELITE_BY_ID, ELITE_HP_MULT, type EliteModDef } from '../../data/eliteModifiers';
import type { Team, World } from '../systems/World';

export interface AiState {
  mode: string;
  t: number;
  [k: string]: unknown;
}

export class Enemy extends Phaser.Physics.Arcade.Image {
  def!: EnemyDef;
  maxHp = 1;
  hp = 1;
  armor = 0;
  resistances: Resistances = {};
  shield = 0;
  maxShield = 0;
  shieldDelay = 2;
  lastHitAt = -99;
  damage = 1;
  baseSpeed = 100;
  attackRateMult = 1;
  radius = 12;
  isElite = false;
  isBoss = false;
  eliteMods: EliteModDef[] = [];
  status: StatusState = createStatusState();
  team: Team = 'enemy';
  hackTimer = 0;
  flashTimer = 0;
  ai: AiState = { mode: 'idle', t: 0 };
  dead = false;
  noReward = false;
  /** Opacité visuelle (camouflage). Une cible camouflée ne peut pas être ciblée automatiquement. */
  cloaked = false;
  /** Invulnérable (phases de boss, transitions). */
  invulnerable = false;
  /** Multiplicateur de dégâts reçus (cœur exposé…). */
  damageTakenMult = 1;
  summonTimer = 0;
  /** Données propres aux boss. */
  bossData: Record<string, unknown> = {};
  /** Nom affiché (boss, élites). */
  displayName = '';
  private auraGfx?: Phaser.GameObjects.Image;
  private shieldGfx?: Phaser.GameObjects.Image;

  setup(def: EnemyDef, sector: { hpMult: number; damageMult: number }, eliteIds: string[] = [], boss = false): this {
    this.def = def;
    this.dead = false;
    this.isBoss = boss;
    this.isElite = eliteIds.length > 0;
    this.eliteMods = eliteIds.map((id) => ELITE_BY_ID[id]).filter(Boolean);
    let hp = def.hp * sector.hpMult;
    let armor = def.armor;
    let speed = def.speed;
    let rate = 1;
    if (this.isElite) hp *= ELITE_HP_MULT;
    for (const m of this.eliteMods) {
      hp *= m.hpMult ?? 1;
      armor += m.armorAdd ?? 0;
      speed *= m.speedMult ?? 1;
      rate *= m.attackRateMult ?? 1;
    }
    this.maxHp = this.hp = Math.round(hp);
    this.armor = armor;
    this.resistances = { ...def.resistances };
    this.baseSpeed = speed;
    this.attackRateMult = rate;
    this.damage = def.damage * sector.damageMult;
    this.radius = def.radius * (this.isElite ? 1.2 : 1);
    const shieldMod = this.eliteMods.find((m) => m.shieldFraction);
    this.maxShield = this.shield = shieldMod ? Math.round(this.maxHp * (shieldMod.shieldFraction ?? 0)) : 0;
    this.shieldDelay = shieldMod?.shieldDelay ?? 2;
    this.status = createStatusState();
    this.team = 'enemy';
    this.hackTimer = 0;
    this.flashTimer = 0;
    this.ai = { mode: 'spawn', t: 0 };
    this.cloaked = false;
    this.invulnerable = false;
    this.damageTakenMult = 1;
    this.summonTimer = 3;
    this.bossData = {};
    this.displayName = def.name;
    this.lastHitAt = -99;

    this.setTexture(`enemy_${def.id}`);
    this.setScale(this.isElite ? 1.2 : 1);
    this.setAlpha(1);
    this.clearTint();
    this.setDepth(6);
    const body = this.body as Phaser.Physics.Arcade.Body;
    const r = this.radius / this.scaleX;
    body.setCircle(r, this.width / 2 - r, this.height / 2 - r);
    body.setAllowGravity(false);
    body.setDrag(0, 0);
    body.setBounce(0);
    body.pushable = !boss && def.ai !== 'mech';

    if (this.isElite) {
      const col = this.eliteMods[0]?.color ?? 0xffffff;
      this.auraGfx = this.scene.add.image(this.x, this.y, 'glow').setTint(col).setBlendMode(Phaser.BlendModes.ADD).setDepth(5).setAlpha(0.5);
      this.auraGfx.setScale((this.radius * 3.4) / 128);
    }
    if (this.maxShield > 0) {
      this.shieldGfx = this.scene.add.image(this.x, this.y, 'ring').setTint(0x48c8ff).setBlendMode(Phaser.BlendModes.ADD).setDepth(7).setAlpha(0.7);
      this.shieldGfx.setScale((this.radius * 2.6) / 128);
    }
    return this;
  }

  get speedFactor(): number {
    return speedMultiplier(this.status, this.isBoss);
  }

  get canAct(): boolean {
    return this.status.frozen <= 0 && this.status.stunned <= 0;
  }

  /** Met à jour les éléments visuels (aura, bouclier, flash, gel, piratage). */
  updateVisuals(dt: number, world: World): void {
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.setTintFill(0xffffff);
      if (this.flashTimer <= 0) this.clearTint();
    } else if (this.status.frozen > 0) this.setTint(0x9ff3ff);
    else if (this.team === 'player') this.setTint(0x3dff8a);
    else if (this.status.burns.length > 0 && Math.floor(world.now * 10) % 2 === 0) this.setTint(0xffb070);
    else if (this.status.nanites && Math.floor(world.now * 8) % 2 === 0) this.setTint(0xa0ff80);
    else this.clearTint();

    if (this.auraGfx) {
      this.auraGfx.setPosition(this.x, this.y);
      this.auraGfx.setAlpha(0.35 + Math.sin(world.now * 5) * 0.15);
      this.auraGfx.setVisible(this.alpha > 0.3);
    }
    if (this.shieldGfx) {
      this.shieldGfx.setPosition(this.x, this.y);
      this.shieldGfx.setVisible(this.shield > 0 && this.alpha > 0.3);
      this.shieldGfx.setAlpha(0.3 + 0.6 * (this.shield / Math.max(1, this.maxShield)));
    }
    // Régénération du bouclier d'élite
    if (this.maxShield > 0 && world.now - this.lastHitAt > this.shieldDelay) {
      this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.25 * dt);
    }
    if (this.hackTimer > 0) {
      this.hackTimer -= dt;
      if (this.hackTimer <= 0) this.team = 'enemy';
    }
  }

  flash(): void {
    this.flashTimer = 0.06;
  }

  cleanup(): void {
    this.auraGfx?.destroy();
    this.shieldGfx?.destroy();
    this.auraGfx = undefined;
    this.shieldGfx = undefined;
  }

  hpRatio(): number {
    return this.hp / Math.max(1, this.maxHp);
  }
}
