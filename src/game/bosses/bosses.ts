// Combats de boss : 4 boss à phases multiples, chaque attaque est signalée avant de frapper.
import Phaser from 'phaser';
import type { RoomScene } from '../../scenes/RoomScene';
import type { Enemy } from '../entities/Enemy';
import type { Updatable } from '../systems/World';
import { chargeStep, createSwarmGroup, drawChargeLine, drawMissileMarks, fireMissiles, shoot } from '../entities/ai';
import { BOSSES_BY_ID, type BossDef } from '../../data/bosses';
import { FONT, PALETTE, css } from '../../theme';
import { settings } from '../settings';
import { RunController } from '../RunController';

const TAU = Math.PI * 2;

// =========================================================================
// Outils communs
// =========================================================================

/** Projectile ennemi depuis un point quelconque. */
function bullet(room: RoomScene, x: number, y: number, angle: number, speed: number, damage: number, source: string, big = false, color: number = PALETTE.danger): void {
  room.spawnProjectile({
    team: 'enemy',
    texture: big ? 'enemy_bullet_big' : 'enemy_bullet',
    x,
    y,
    angle,
    speed,
    range: 1400,
    color,
    enemyHit: { damage, source },
    trail: false,
  });
}

/** Anneau de projectiles. */
function ring(room: RoomScene, x: number, y: number, n: number, speed: number, damage: number, source: string, offset = 0, big = false): void {
  for (let i = 0; i < n; i++) bullet(room, x, y, offset + (i / n) * TAU, speed, damage, source, big);
}

/** Distance d'un point à un segment. */
function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = Phaser.Math.Clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * Rayon laser : ligne fine d'avertissement (`warn` s), puis rayon actif (`active` s).
 * Peut pivoter pendant la phase active (vitesse angulaire `spin`).
 */
class Beam implements Updatable {
  private t = 0;
  private hitDone = false;
  constructor(
    private room: RoomScene,
    private ox: () => { x: number; y: number },
    private angle: number,
    private warn: number,
    private active: number,
    private damage: number,
    private source: string,
    private color: number = PALETTE.magenta,
    private spin = 0,
    private width = 16,
    private length = 1600,
  ) {}

  update(dt: number): boolean {
    const r = this.room;
    this.t += dt;
    const o = this.ox();
    const firing = this.t >= this.warn;
    if (firing) this.angle += this.spin * dt;
    const ex = o.x + Math.cos(this.angle) * this.length;
    const ey = o.y + Math.sin(this.angle) * this.length;
    const g = r.telegraph;
    if (!firing) {
      const k = this.t / this.warn;
      g.lineStyle(2, this.color, 0.3 + 0.5 * k);
      g.lineBetween(o.x, o.y, ex, ey);
      if (this.spin) {
        // Flèche indiquant le sens de rotation
        const a2 = this.angle + Math.sign(this.spin) * 0.15;
        g.lineStyle(1, this.color, 0.5);
        g.lineBetween(o.x, o.y, o.x + Math.cos(a2) * 300, o.y + Math.sin(a2) * 300);
      }
      return true;
    }
    g.lineStyle(this.width * 2.2, this.color, 0.18);
    g.lineBetween(o.x, o.y, ex, ey);
    g.lineStyle(this.width, this.color, 0.85);
    g.lineBetween(o.x, o.y, ex, ey);
    g.lineStyle(this.width * 0.35, 0xffffff, 0.95);
    g.lineBetween(o.x, o.y, ex, ey);
    const p = r.player;
    if (!p.dead && segDist(p.x, p.y, o.x, o.y, ex, ey) < this.width / 2 + 12) {
      // Un rayon qui pivote peut toucher plusieurs fois (avec l'invulnérabilité du joueur entre deux)
      if (!this.hitDone || this.spin) {
        r.damagePlayer({ damage: this.damage, source: this.source, type: 'plasma' });
        this.hitDone = true;
      }
    }
    return this.t < this.warn + this.active;
  }
}

/** Zone au sol : signal puis dégâts réguliers tant qu'elle est active. */
class Zone implements Updatable {
  private t = 0;
  private tick = 0;
  constructor(
    private room: RoomScene,
    private rect: Phaser.Geom.Rectangle,
    private warn: number,
    private active: number,
    private damage: number,
    private source: string,
    private color: number = PALETTE.cyan,
  ) {}

  update(dt: number): boolean {
    const r = this.room;
    this.t += dt;
    const g = r.telegraph;
    const z = this.rect;
    if (this.t < this.warn) {
      const k = this.t / this.warn;
      g.lineStyle(2, this.color, 0.4 + 0.5 * k);
      g.strokeRect(z.x, z.y, z.width, z.height);
      g.fillStyle(this.color, 0.05 + 0.12 * k);
      g.fillRect(z.x, z.y, z.width, z.height);
      return true;
    }
    g.fillStyle(this.color, 0.28 + 0.1 * Math.sin(this.t * 30));
    g.fillRect(z.x, z.y, z.width, z.height);
    g.lineStyle(3, 0xffffff, 0.7);
    g.strokeRect(z.x, z.y, z.width, z.height);
    this.tick -= dt;
    const p = r.player;
    if (this.tick <= 0 && !p.dead && Phaser.Geom.Rectangle.Contains(z, p.x, p.y)) {
      r.damagePlayer({ damage: this.damage, source: this.source, type: 'emp' });
      this.tick = 0.5;
    }
    if (r.rng.chance(0.3)) r.fx.burst(z.x + r.rng.range(0, z.width), z.y + r.rng.range(0, z.height), this.color, 1, 0.4);
    return this.t < this.warn + this.active;
  }
}

/** Texte d'annonce fixé à l'écran. */
function announce(room: RoomScene, text: string, color: number, duration = 3200): void {
  const W = room.scale.width;
  const t = room.add
    .text(W / 2, 96, text, { fontFamily: FONT, fontSize: '18px', color: css(color), stroke: '#05060d', strokeThickness: 4, align: 'center', wordWrap: { width: 900 } })
    .setOrigin(0.5, 0)
    .setScrollFactor(0)
    .setDepth(300);
  room.tweens.add({ targets: t, alpha: 0, delay: duration - 600, duration: 600, onComplete: () => t.destroy() });
}

// =========================================================================
// Base commune
// =========================================================================

abstract class BossScript implements Updatable {
  phase = 1;
  /** Temps avant la prochaine attaque. */
  cd = 2.2;
  /** Pause d'introduction / de transition (aucune attaque). */
  hold = 2;
  /** Mise à l'échelle par le niveau d'alerte (vitesse des boss). */
  readonly pace: number;
  readonly dmg: number;
  ended = false;

  constructor(
    protected room: RoomScene,
    public boss: Enemy,
    protected def: BossDef,
  ) {
    this.pace = RunController.get().alert.bossSpeedMult;
    this.dmg = boss.damage;
    boss.displayName = def.name;
    boss.bossData.phase = 1;
    announce(room, `${def.name.toUpperCase()} — ${def.title}\n${def.intro}`, def.color, 3800);
  }

  get p() {
    return this.room.player;
  }

  get angleToPlayer(): number {
    return Math.atan2(this.p.y - this.boss.y, this.p.x - this.boss.x);
  }

  get distToPlayer(): number {
    return Math.hypot(this.p.y - this.boss.y, this.p.x - this.boss.x);
  }

  update(dt: number): boolean {
    const b = this.boss;
    if (this.ended) return false;
    if (b.dead) {
      this.onDeath();
      return false;
    }
    // Changement de phase
    const next = this.def.phaseThresholds[this.phase - 1];
    if (next !== undefined && b.hp / b.maxHp <= next) {
      this.phase++;
      b.bossData.phase = this.phase;
      this.hold = 1.4;
      b.invulnerable = true;
      this.room.time.delayedCall(1400, () => (b.invulnerable = false));
      for (const pr of this.room.projectilesOf('enemy')) pr.kill();
      this.room.fx.ring(b.x, b.y, 220, this.def.color, 600);
      this.room.fx.shake(10, 400);
      this.room.sfx.play('glitch');
      if (!settings.noStrobe && !settings.reducedEffects) this.room.cameras.main.flash(180, 255, 43, 214, true);
      announce(this.room, `PHASE ${this.phase}`, this.def.color, 1600);
      this.onPhase(this.phase);
    }
    if (this.hold > 0) {
      this.hold -= dt;
      b.setVelocity(0, 0);
      return true;
    }
    if (!b.canAct || this.p.dead) {
      b.setVelocity(0, 0);
      return true;
    }
    this.tick(dt * this.pace);
    return true;
  }

  protected abstract tick(dt: number): void;
  protected onPhase(_phase: number): void {}

  /** Mort du boss : réplique, nettoyage, fin de salle. */
  protected onDeath(): void {
    this.ended = true;
    const r = this.room;
    announce(r, this.def.outro, this.def.color, 3000);
    for (const pr of r.projectilesOf('enemy')) pr.kill();
    for (const e of r.enemies) {
      if (!e.dead && e !== this.boss) {
        e.noReward = true;
        r.killEnemy(e, null);
      }
    }
    r.fx.shake(16, 700);
    r.fx.burst(this.boss.x, this.boss.y, this.def.color, 80, 2.4);
    r.time.delayedCall(1500, () => r.onCleared());
  }

  /** Déplacement en gardant une distance préférée avec le joueur. */
  protected keepDistance(pref: number, speed: number): void {
    const b = this.boss;
    const d = this.distToPlayer;
    const a = this.angleToPlayer;
    const dir = d > pref + 40 ? 1 : d < pref - 40 ? -1 : 0;
    const strafe = Math.sin(this.room.now * 0.7) * 0.6;
    b.setVelocity((Math.cos(a) * dir + Math.cos(a + Math.PI / 2) * strafe) * speed * b.speedFactor, (Math.sin(a) * dir + Math.sin(a + Math.PI / 2) * strafe) * speed * b.speedFactor);
    b.setRotation(Phaser.Math.Angle.RotateTo(b.rotation, a, 0.05));
  }
}

// =========================================================================
// Sentinelle Mk-IV (secteur 1)
// =========================================================================

class SentinelScript extends BossScript {
  private mode: 'move' | 'burstWarn' | 'burst' | 'windup' | 'charge' | 'spiral' = 'move';
  private t = 0;
  private volleys = 0;
  private spiralAngle = 0;
  private summon = 10;

  protected tick(dt: number): void {
    const b = this.boss;
    const r = this.room;
    drawMissileMarks(b, r, 55);
    switch (this.mode) {
      case 'move': {
        this.keepDistance(260, b.baseSpeed);
        this.cd -= dt;
        if (this.phase >= 3) {
          this.summon -= dt;
          if (this.summon <= 0) {
            this.summon = 11;
            for (let i = 0; i < 3; i++) r.spawnEnemy('security_drone', b.x + r.rng.range(-60, 60), b.y + r.rng.range(-60, 60), { noReward: true });
          }
        }
        if (this.cd > 0) return;
        const roll = r.rng.next();
        if (this.phase >= 2 && roll < 0.35) {
          this.mode = 'windup';
          this.t = 0.9;
          b.ai.angle = this.angleToPlayer;
          r.sfx.play('telegraph', { pitch: 0.4 });
        } else if (this.phase >= 2 && roll < 0.55) {
          this.mode = 'spiral';
          this.t = 3;
        } else if (roll < 0.75) {
          this.mode = 'burstWarn';
          this.t = 0.55;
          this.volleys = this.phase >= 3 ? 4 : 3;
          r.sfx.play('telegraph', { pitch: 0.7 });
        } else {
          const n = this.phase >= 3 ? 9 : 6;
          const pts = [];
          for (let i = 0; i < n; i++) pts.push({ x: this.p.x + r.rng.range(-140, 140), y: this.p.y + r.rng.range(-140, 140) });
          fireMissiles(b, r, pts, this.dmg * 1.2, 55, 1.1);
          this.cd = 2.4;
        }
        break;
      }
      case 'burstWarn':
        b.setVelocity(0, 0);
        this.t -= dt;
        r.telegraph.lineStyle(3, PALETTE.danger, 0.8);
        r.telegraph.strokeCircle(b.x, b.y, b.radius + 10 + (1 - this.t / 0.55) * 20);
        if (this.t <= 0) {
          this.mode = 'burst';
          this.t = 0;
        }
        break;
      case 'burst':
        b.setVelocity(0, 0);
        this.t -= dt;
        if (this.t <= 0) {
          const a = this.angleToPlayer;
          for (let i = -2; i <= 2; i++) shoot(b, r, a + i * 0.16, 380, this.dmg, { big: true });
          r.sfx.play('shoot', { type: 'kinetic', pitch: 0.6 });
          this.volleys--;
          this.t = 0.32;
          if (this.volleys <= 0) {
            this.mode = 'move';
            this.cd = this.phase >= 3 ? 1.2 : 1.8;
          }
        }
        break;
      case 'windup':
        b.setVelocity(0, 0);
        this.t -= dt;
        drawChargeLine(b, r, b.ai.angle as number, 1 - this.t / 0.9, b.radius);
        b.setRotation(b.ai.angle as number);
        if (this.t <= 0) {
          this.mode = 'charge';
          b.ai.t = 0.85;
          b.ai.hitDone = false;
          r.sfx.play('dash', { pitch: 0.3 });
        }
        break;
      case 'charge':
        if (chargeStep(b, r, dt, this.p, 640, this.dmg * 2)) {
          // Impact : onde de projectiles
          ring(r, b.x, b.y, 14, 260, this.dmg * 0.8, this.def.name);
          this.mode = 'move';
          this.cd = 1.6;
        }
        break;
      case 'spiral':
        b.setVelocity(0, 0);
        this.t -= dt;
        this.spiralAngle += dt * 2.4;
        if (Math.floor(this.t * 12) !== Math.floor((this.t + dt) * 12)) {
          for (let k = 0; k < 3; k++) bullet(r, b.x, b.y, this.spiralAngle + (k * TAU) / 3, 230, this.dmg * 0.8, this.def.name);
        }
        if (this.t <= 0) {
          this.mode = 'move';
          this.cd = 1.5;
        }
        break;
    }
  }
}

// =========================================================================
// Reine de l'Essaim (secteur 2)
// =========================================================================

class QueenScript extends BossScript {
  private mode: 'move' | 'sprayWarn' | 'burrow' | 'emerge' = 'move';
  private t = 0;
  private spawnT = 3;
  private sprayAngle = 0;
  private auraTick = 0;

  private nanobots(): number {
    return this.room.enemies.filter((e) => !e.dead && e.def.id === 'nanobot_swarm').length;
  }

  private spawnSwarm(n: number): void {
    const r = this.room;
    const b = this.boss;
    const group = createSwarmGroup();
    for (let i = 0; i < n; i++) {
      const a = r.rng.range(0, TAU);
      const e = r.spawnEnemy('nanobot_swarm', b.x + Math.cos(a) * 50, b.y + Math.sin(a) * 50, { noReward: true });
      e.ai.group = group;
      group.members.push(e);
    }
    r.fx.ring(b.x, b.y, 80, 0x7dff4a, 300);
  }

  protected tick(dt: number): void {
    const b = this.boss;
    const r = this.room;
    // Aura toxique (phase 3)
    if (this.phase >= 3 && this.mode !== 'burrow') {
      const R = 150;
      r.telegraph.lineStyle(2, 0x7dff4a, 0.5);
      r.telegraph.strokeCircle(b.x, b.y, R);
      r.telegraph.fillStyle(0x7dff4a, 0.06);
      r.telegraph.fillCircle(b.x, b.y, R);
      this.auraTick -= dt;
      if (this.auraTick <= 0 && this.distToPlayer < R) {
        r.damagePlayer({ damage: this.dmg * 0.5, source: 'Aura de nanites', type: 'nanites' });
        this.auraTick = 0.5;
      }
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.mode === 'move') {
      this.spawnT = this.phase >= 3 ? 6 : 8.5;
      if (this.nanobots() < 30) this.spawnSwarm(this.phase >= 2 ? 10 : 8);
    }
    switch (this.mode) {
      case 'move': {
        this.keepDistance(220, b.baseSpeed);
        this.cd -= dt;
        if (this.cd > 0) return;
        if (this.phase >= 2 && r.rng.chance(0.4)) {
          this.mode = 'burrow';
          this.t = 1.6;
          b.invulnerable = true;
          b.setAlpha(0.15);
          r.sfx.play('glitch');
        } else {
          this.mode = 'sprayWarn';
          this.t = 0.7;
          this.sprayAngle = this.angleToPlayer;
        }
        break;
      }
      case 'sprayWarn': {
        b.setVelocity(0, 0);
        this.t -= dt;
        const k = 1 - this.t / 0.7;
        const spread = 0.6;
        r.telegraph.fillStyle(0x7dff4a, 0.08 + 0.18 * k);
        r.telegraph.slice(b.x, b.y, 420, this.sprayAngle - spread, this.sprayAngle + spread, false);
        r.telegraph.fillPath();
        if (this.t <= 0) {
          const n = this.phase >= 3 ? 13 : 9;
          for (let i = 0; i < n; i++) bullet(r, b.x, b.y, this.sprayAngle - spread + (i / (n - 1)) * spread * 2, 300 + r.rng.range(-40, 40), this.dmg, 'Acide de la Reine', false, 0x7dff4a);
          r.sfx.play('shoot', { type: 'nanites', pitch: 0.6 });
          this.mode = 'move';
          this.cd = this.phase >= 3 ? 1.3 : 2;
        }
        break;
      }
      case 'burrow': {
        // Sous terre : se dirige vers le joueur ; la cible au sol est signalée
        this.t -= dt;
        const a = this.angleToPlayer;
        b.setVelocity(Math.cos(a) * 340, Math.sin(a) * 340);
        if (r.rng.chance(0.5)) r.fx.burst(b.x, b.y, 0x7dff4a, 1, 0.4);
        if (this.t <= 0.6) {
          b.setVelocity(0, 0);
          r.telegraph.lineStyle(3, PALETTE.danger, 0.9);
          r.telegraph.strokeCircle(b.x, b.y, 100);
          r.telegraph.fillStyle(PALETTE.danger, 0.12 + 0.2 * (1 - this.t / 0.6));
          r.telegraph.fillCircle(b.x, b.y, 100 * (1 - this.t / 0.6));
        }
        if (this.t <= 0) {
          this.mode = 'emerge';
          b.invulnerable = false;
          b.setAlpha(1);
          if (this.distToPlayer < 100 + 12) r.damagePlayer({ damage: this.dmg * 2, source: 'Émergence de la Reine', type: 'nanites' });
          ring(r, b.x, b.y, 18, 240, this.dmg * 0.8, this.def.name, r.rng.range(0, 1));
          r.fx.shake(8, 250);
          r.fx.burst(b.x, b.y, 0x7dff4a, 30, 1.5);
          r.sfx.play('explosion', { vol: 0.6 });
          this.t = 0.6;
        }
        break;
      }
      case 'emerge':
        b.setVelocity(0, 0);
        this.t -= dt;
        if (this.t <= 0) {
          this.mode = 'move';
          this.cd = 1.4;
        }
        break;
    }
  }

  protected onDeath(): void {
    this.boss.setAlpha(1);
    super.onDeath();
  }
}

// =========================================================================
// Spectre (secteur 3)
// =========================================================================

class SpectreScript extends BossScript {
  private mode: 'stalk' | 'blinkWarn' | 'slashWarn' | 'kunai' = 'stalk';
  private t = 0;
  private dest = { x: 0, y: 0 };
  private clones: Enemy[] = [];
  private beamT = 6;

  protected onPhase(phase: number): void {
    if (phase === 2) this.spawnClones();
  }

  private spawnClones(): void {
    const r = this.room;
    const b = this.boss;
    for (let i = 0; i < 2; i++) {
      const a = r.rng.range(0, TAU);
      const c = r.spawnEnemy('spectre', b.x + Math.cos(a) * 120, b.y + Math.sin(a) * 120, { noReward: true });
      c.maxHp = c.hp = Math.round(b.maxHp * 0.06);
      c.displayName = 'Leurre holographique';
      c.bossData.clone = true;
      c.bossData.cd = r.rng.range(1, 2.5);
      this.clones.push(c);
    }
    r.fx.floatText(b.x, b.y - 40, 'LEURRES', PALETTE.violet, 14);
  }

  private updateClones(dt: number): void {
    const r = this.room;
    this.clones = this.clones.filter((c) => !c.dead);
    for (const c of this.clones) {
      const a = Math.atan2(this.p.y - c.y, this.p.x - c.x);
      const d = Math.hypot(this.p.y - c.y, this.p.x - c.x);
      const dir = d > 260 ? 1 : -0.5;
      c.setVelocity(Math.cos(a) * 150 * dir, Math.sin(a) * 150 * dir);
      c.setRotation(a);
      c.setAlpha(0.55 + 0.4 * Math.sin(r.now * 9 + c.x));
      c.bossData.cd = (c.bossData.cd as number) - dt;
      if ((c.bossData.cd as number) <= 0) {
        c.bossData.cd = r.rng.range(1.8, 2.8);
        bullet(r, c.x, c.y, a, 420, this.dmg * 0.6, 'Leurre holographique', false, PALETTE.violet);
      }
    }
    if (this.phase >= 2 && this.clones.length === 0 && r.rng.chance(dt * 0.08)) this.spawnClones();
  }

  protected tick(dt: number): void {
    const b = this.boss;
    const r = this.room;
    this.updateClones(dt);
    // Balayages laser depuis les bords (phase 3)
    if (this.phase >= 3) {
      this.beamT -= dt;
      if (this.beamT <= 0) {
        this.beamT = 7;
        const W = r.arena.width;
        const H = r.arena.height;
        const fromLeft = r.rng.chance(0.5);
        const origin = fromLeft ? { x: 0, y: H / 2 } : { x: W, y: H / 2 };
        const start = fromLeft ? -1.1 : Math.PI + 1.1;
        r.addUpdatable(new Beam(r, () => origin, start, 1.1, 1.8, this.dmg * 1.3, 'Laser de l\'usine', PALETTE.violet, fromLeft ? 1.2 : -1.2, 18, 2200));
      }
    }
    switch (this.mode) {
      case 'stalk': {
        // Camouflé : presque invisible, se rapproche en zigzag
        b.cloaked = true;
        b.setAlpha(0.12 + 0.06 * Math.sin(r.now * 10));
        this.keepDistance(220, b.baseSpeed * 0.8);
        this.cd -= dt;
        if (this.cd > 0) return;
        if (r.rng.chance(0.6)) {
          // Téléportation derrière le joueur
          const a = this.p.aimAngle + Math.PI;
          let x = this.p.x + Math.cos(a) * 90;
          let y = this.p.y + Math.sin(a) * 90;
          if (!r.arena.isWalkable(x, y)) {
            x = this.p.x;
            y = this.p.y;
          }
          this.dest = { x, y };
          this.mode = 'blinkWarn';
          this.t = this.phase >= 3 ? 0.55 : 0.7;
          r.sfx.play('telegraph', { pitch: 1.4 });
        } else {
          this.mode = 'kunai';
          this.t = 0.45;
        }
        break;
      }
      case 'blinkWarn': {
        b.setVelocity(0, 0);
        this.t -= dt;
        const k = 1 - this.t / 0.7;
        r.telegraph.lineStyle(2, PALETTE.violet, 0.9);
        r.telegraph.strokeCircle(this.dest.x, this.dest.y, 30 + 20 * (1 - k));
        r.telegraph.fillStyle(PALETTE.violet, 0.15 + 0.2 * k);
        r.telegraph.fillCircle(this.dest.x, this.dest.y, 18);
        if (this.t <= 0) {
          r.fx.burst(b.x, b.y, PALETTE.violet, 12, 1);
          b.setPosition(this.dest.x, this.dest.y);
          b.cloaked = false;
          b.setAlpha(1);
          r.fx.burst(b.x, b.y, PALETTE.violet, 16, 1.2);
          r.sfx.play('dash', { pitch: 1.6 });
          this.mode = 'slashWarn';
          this.t = 0.4;
          b.ai.angle = this.angleToPlayer;
        }
        break;
      }
      case 'slashWarn': {
        b.setVelocity(0, 0);
        this.t -= dt;
        const a = b.ai.angle as number;
        const k = 1 - this.t / 0.4;
        r.telegraph.fillStyle(PALETTE.danger, 0.12 + 0.3 * k);
        r.telegraph.slice(b.x, b.y, 95, a - 1.1, a + 1.1, false);
        r.telegraph.fillPath();
        b.setRotation(a);
        if (this.t <= 0) {
          const pa = this.angleToPlayer;
          const diff = Math.abs(Phaser.Math.Angle.Wrap(pa - a));
          if (this.distToPlayer < 95 + 12 && diff < 1.1) r.damagePlayer({ damage: this.dmg * 1.8, source: 'Lame du Spectre', type: 'kinetic' });
          r.fx.ring(b.x, b.y, 95, PALETTE.white, 180);
          r.sfx.play('melee');
          if (!settings.noStrobe && !settings.reducedEffects) r.cameras.main.flash(60, 176, 92, 255, true);
          this.mode = 'stalk';
          this.cd = this.phase >= 3 ? 1.1 : 1.7;
        }
        break;
      }
      case 'kunai':
        b.cloaked = false;
        b.setAlpha(0.8);
        b.setVelocity(0, 0);
        this.t -= dt;
        if (this.t <= 0) {
          const a = this.angleToPlayer;
          const n = this.phase >= 2 ? 5 : 3;
          for (let i = 0; i < n; i++) bullet(r, b.x, b.y, a + (i - (n - 1) / 2) * 0.14, 560, this.dmg * 0.8, 'Kunaï du Spectre', false, PALETTE.violet);
          r.sfx.play('shoot', { type: 'kinetic', pitch: 1.5 });
          this.mode = 'stalk';
          this.cd = 1.2;
        }
        break;
    }
  }

  protected onDeath(): void {
    this.boss.cloaked = false;
    this.boss.setAlpha(1);
    super.onDeath();
  }
}

// =========================================================================
// HELIX (secteur 4)
// =========================================================================

class HelixScript extends BossScript {
  private spiral = 0;
  private spawnT = 12;
  private zoneT = 3;
  private reborn = false;
  private readonly phase4: boolean;
  private orbit = 0;
  private nodes: Phaser.GameObjects.Image[] = [];

  constructor(room: RoomScene, boss: Enemy, def: BossDef) {
    super(room, boss, def);
    this.phase4 = RunController.get().alert.helixPhase4;
    (boss.body as Phaser.Physics.Arcade.Body).setImmovable(true);
    for (let i = 0; i < 3; i++) {
      this.nodes.push(room.add.image(boss.x, boss.y, 'helix_node').setBlendMode(Phaser.BlendModes.ADD).setDepth(7));
    }
  }

  private nodePos(i: number): { x: number; y: number } {
    const a = this.orbit + (i / this.nodes.length) * TAU;
    return { x: this.boss.x + Math.cos(a) * 110, y: this.boss.y + Math.sin(a) * 110 };
  }

  update(dt: number): boolean {
    const b = this.boss;
    // Phase 4 (alerte 10) : renaissance à la « mort »
    if (this.phase4 && !this.reborn && b.hp <= b.maxHp * 0.02 && !b.dead) {
      this.reborn = true;
      b.hp = Math.round(b.maxHp * 0.35);
      this.phase = 4;
      b.bossData.phase = 4;
      this.hold = 2;
      b.invulnerable = true;
      this.room.time.delayedCall(2000, () => (b.invulnerable = false));
      announce(this.room, 'SINGULARITÉ — « Je ne peux pas mourir. Je suis une sauvegarde. »', PALETTE.magenta, 3000);
      this.room.fx.shake(14, 800);
    }
    return super.update(dt);
  }

  protected onPhase(phase: number): void {
    if (phase === 2) announce(this.room, '« Reconfiguration de l\'arène. »', PALETTE.cyan, 2200);
    if (phase === 3) announce(this.room, '« ERREUR. ERREUR. Vous n\'êtes pas censé être ici. »', PALETTE.magenta, 2400);
  }

  protected tick(dt: number): void {
    const b = this.boss;
    const r = this.room;
    const speed = this.phase >= 4 ? 1.35 : 1;
    b.setVelocity(0, 0);
    this.orbit += dt * (0.6 + 0.3 * this.phase);
    this.nodes.forEach((n, i) => {
      const p = this.nodePos(i);
      n.setPosition(p.x, p.y).setRotation(this.orbit * 2);
    });
    // Effet glitch (phase 3+)
    if (this.phase >= 3 && !settings.reducedEffects && r.rng.chance(dt * 0.6)) {
      r.fx.shake(3, 120);
      b.setX(b.x + r.rng.range(-4, 4));
    }

    // Renforts
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = this.phase >= 3 ? 14 : 18;
      const ids = ['cyborg_soldier', 'security_drone', 'hacker', 'kamikaze'];
      const id = r.rng.pick(ids);
      const n = id === 'security_drone' ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const sp = r.rng.pick(r.arena.layout.spawns);
        const c = r.arena.tileCenter(sp.col, sp.row);
        r.spawnEnemy(id, c.x, c.y, { noReward: true });
      }
    }

    // Zones électrifiées (phase 2+) : quadrants de l'arène
    if (this.phase >= 2) {
      this.zoneT -= dt;
      if (this.zoneT <= 0) {
        this.zoneT = 5.5 / speed;
        const W = r.arena.width;
        const H = r.arena.height;
        const pattern = r.rng.int(0, 2);
        const rects: Phaser.Geom.Rectangle[] = [];
        if (pattern === 0) {
          const left = r.rng.chance(0.5);
          rects.push(new Phaser.Geom.Rectangle(left ? 0 : W / 2, 0, W / 2, H));
        } else if (pattern === 1) {
          for (let i = 0; i < 4; i++) if ((i + (r.rng.chance(0.5) ? 1 : 0)) % 2 === 0) rects.push(new Phaser.Geom.Rectangle((i % 2) * (W / 2), Math.floor(i / 2) * (H / 2), W / 2, H / 2));
        } else {
          for (let i = 0; i < 5; i += 2) rects.push(new Phaser.Geom.Rectangle((i * W) / 5, 0, W / 5, H));
        }
        for (const z of rects) r.addUpdatable(new Zone(r, z, 1.3, 2.2, this.dmg * 0.7, 'Sol électrifié d\'HELIX'));
      }
    }

    drawMissileMarks(b, r, 55);
    this.cd -= dt * speed;
    if (this.cd > 0) return;
    const roll = r.rng.next();
    if (roll < 0.35) {
      // Rayons rotatifs depuis le noyau
      const n = this.phase >= 3 ? 3 : 2;
      const a0 = this.angleToPlayer + Math.PI / 2;
      const spin = (r.rng.chance(0.5) ? 1 : -1) * (0.7 + 0.15 * this.phase);
      for (let i = 0; i < n; i++) r.addUpdatable(new Beam(r, () => ({ x: b.x, y: b.y }), a0 + (i * TAU) / n, 1.2, 2.6, this.dmg * 1.2, 'Rayon d\'HELIX', PALETTE.magenta, spin, 18));
      this.cd = 4.2;
    } else if (roll < 0.6) {
      // Anneaux décalés depuis les nœuds
      this.nodes.forEach((_, i) => {
        const p = this.nodePos(i);
        r.fx.ring(p.x, p.y, 40, PALETTE.cyan, 400);
        r.time.delayedCall(450, () => ring(r, p.x, p.y, 10, 210, this.dmg * 0.8, 'Nœud d\'HELIX', this.orbit));
      });
      r.sfx.play('telegraph', { pitch: 0.8 });
      this.cd = 2.4;
    } else if (roll < 0.8 || this.phase < 3) {
      // Missiles
      const pts = [];
      const n = 4 + this.phase * 2;
      for (let i = 0; i < n; i++) pts.push({ x: this.p.x + r.rng.range(-160, 160), y: this.p.y + r.rng.range(-160, 160) });
      fireMissiles(b, r, pts, this.dmg * 1.2, 55, 1.2);
      this.cd = 2.8;
    } else {
      // Spirale (phase 3+)
      r.time.addEvent({
        delay: 70,
        repeat: 44,
        callback: () => {
          if (b.dead) return;
          this.spiral += 0.32;
          for (let k = 0; k < 4; k++) bullet(r, b.x, b.y, this.spiral + (k * TAU) / 4, 210, this.dmg * 0.7, 'Spirale d\'HELIX');
        },
      });
      this.cd = 4.5;
    }
  }

  protected onDeath(): void {
    for (const n of this.nodes) n.destroy();
    super.onDeath();
  }
}

// =========================================================================
// Démarrage
// =========================================================================

const SCRIPTS: Record<string, new (room: RoomScene, boss: Enemy, def: BossDef) => BossScript> = {
  sentinel: SentinelScript,
  swarm_queen: QueenScript,
  spectre: SpectreScript,
  helix: HelixScript,
};

export function startBoss(room: RoomScene, bossId: string): void {
  const def = BOSSES_BY_ID[bossId] ?? BOSSES_BY_ID.sentinel;
  const x = room.arena.width / 2;
  const y = room.arena.height / (def.id === 'helix' ? 2 : 3);
  const e = room.spawnEnemy(def.id, x, y, { boss: true });
  room.bossEnemy = e;
  const Script = SCRIPTS[def.id];
  room.bossScript = new Script(room, e, def);
  room.sfx.play('bossRoar');
}
