// Comportements de tir. Chaque arme de src/data/weapons.ts référence un de ces comportements.
import Phaser from 'phaser';
import { DAMAGE_COLORS, PALETTE } from '../../theme';
import type { WeaponBehavior } from '../../core/defs';
import type { FireContext } from './WeaponController';
import type { Enemy } from '../entities/Enemy';
import { AllyDrone } from '../entities/Ally';

export interface Behavior {
  fire(ctx: FireContext): void;
}

const DEG = Math.PI / 180;

/** Angles d'un tir multiple : éventail centré, 6° entre les projectiles. */
function fan(count: number, base: number, stepDeg = 6): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(base + (i - (count - 1) / 2) * stepDeg * DEG);
  return out;
}

function muzzleFlash(ctx: FireContext, color: number, size = 1): void {
  ctx.world.fx.burst(ctx.x, ctx.y, color, Math.round(3 * size), 0.6 * size);
}

const projectile: Behavior = {
  fire(ctx) {
    const { world, wc } = ctx;
    const s = wc.stats;
    const color = DAMAGE_COLORS[s.type];
    for (const base of fan(1 + s.multishot, ctx.angle)) {
      const a = base + world.rng.range(-s.spread / 2, s.spread / 2) * DEG;
      world.spawnProjectile({
        team: 'player',
        texture: `bullet_${s.type}`,
        x: ctx.x,
        y: ctx.y,
        angle: a,
        speed: s.projectileSpeed,
        range: s.range,
        pierce: s.pierce,
        ricochet: s.ricochet,
        color,
        hit: wc.makeHit({ dirX: Math.cos(a), dirY: Math.sin(a) }),
        kind: wc.def.id === 'nanite_needler' ? 'needle' : 'bullet',
      });
    }
    muzzleFlash(ctx, color);
    world.sfx.play('shoot', { type: s.type });
    ctx.player.recoil(1.5);
  },
};

const spread: Behavior = {
  fire(ctx) {
    const { world, wc } = ctx;
    const s = wc.stats;
    const color = DAMAGE_COLORS[s.type];
    const n = s.pellets * (1 + s.multishot);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const a = ctx.angle + (t - 0.5) * s.spread * DEG + world.rng.range(-2, 2) * DEG;
      world.spawnProjectile({
        team: 'player',
        texture: `bullet_${s.type}`,
        x: ctx.x,
        y: ctx.y,
        angle: a,
        speed: s.projectileSpeed * world.rng.range(0.85, 1.1),
        range: s.range * world.rng.range(0.85, 1),
        pierce: s.pierce,
        ricochet: s.ricochet,
        color,
        scale: 0.8,
        hit: wc.makeHit({ dirX: Math.cos(a), dirY: Math.sin(a) }),
      });
    }
    muzzleFlash(ctx, color, 2);
    world.fx.shake(3, 80);
    world.sfx.play('shoot', { type: 'kinetic', pitch: 0.7, vol: 1.3 });
    ctx.player.recoil(6);
  },
};

/** Railgun : rayon instantané qui traverse tous les ennemis, arrêté par les murs. */
const charge: Behavior = {
  fire(ctx) {
    const { world, wc, player } = ctx;
    const s = wc.stats;
    const ratio = wc.chargeRatio();
    const maxDmg = (wc.def.chargeDamageMax ?? s.damage) * (s.damage / wc.def.damage);
    const dmg = s.damage + (maxDmg - s.damage) * ratio;
    const a = ctx.angle;
    // Point d'arrêt contre les murs
    let ex = ctx.x;
    let ey = ctx.y;
    for (let l = 0; l < s.range; l += 12) {
      const nx = ctx.x + Math.cos(a) * l;
      const ny = ctx.y + Math.sin(a) * l;
      if (!world.isWalkable(nx, ny)) break;
      ex = nx;
      ey = ny;
    }
    const line = new Phaser.Geom.Line(ctx.x, ctx.y, ex, ey);
    const hits: Enemy[] = [];
    for (const e of world.hostilesOf('player')) {
      const p = Phaser.Geom.Line.GetNearestPoint(line, new Phaser.Geom.Point(e.x, e.y));
      const onSeg = Math.min(ctx.x, ex) - 1 <= p.x && p.x <= Math.max(ctx.x, ex) + 1 && Math.min(ctx.y, ey) - 1 <= p.y && p.y <= Math.max(ctx.y, ey) + 1;
      if (onSeg && Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < e.radius + 8 + ratio * 6) hits.push(e);
    }
    for (const e of hits) world.damageEnemy(e, wc.makeHit({ baseDamage: dmg, dirX: Math.cos(a), dirY: Math.sin(a) }));
    // Visuel : faisceau épais qui s'estompe
    const g = world.stage.add.graphics().setDepth(12).setBlendMode(Phaser.BlendModes.ADD);
    const width = 4 + ratio * 8;
    g.lineStyle(width * 3, PALETTE.cyan, 0.15);
    g.lineBetween(ctx.x, ctx.y, ex, ey);
    g.lineStyle(width, PALETTE.cyan, 0.9);
    g.lineBetween(ctx.x, ctx.y, ex, ey);
    g.lineStyle(width * 0.35, 0xffffff, 1);
    g.lineBetween(ctx.x, ctx.y, ex, ey);
    world.stage.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
    world.fx.burst(ex, ey, PALETTE.cyan, 10);
    if (s.special === 'overcharge' && ratio >= 0.98) world.explode(ex, ey, 110, 'player', wc.makeHit({ baseDamage: dmg * 0.6, type: 'emp', statusChance: 0.5 }), PALETTE.cyan);
    world.fx.shake(4 + ratio * 6, 140);
    if (hits.length > 0) world.fx.hitStop(30 + ratio * 40);
    world.sfx.play('shoot', { type: 'kinetic', pitch: 0.4, vol: 1.5 });
    world.sfx.play('zap', { pitch: 0.5 });
    player.recoil(10 + ratio * 10);
  },
};

/** Lame : arc devant le joueur, combo de 3 coups ; le 3e renvoie les projectiles. */
const melee: Behavior = {
  fire(ctx) {
    const { world, wc, player } = ctx;
    const s = wc.stats;
    wc.combo = (wc.combo % 3) + 1;
    wc.comboTimer = 0.9;
    const finisher = wc.combo === 3;
    const range = s.range * (finisher ? 1.2 : 1);
    const arc = (wc.def.arc ?? 100) * DEG * (finisher ? 1.25 : 1);
    const mult = finisher ? (wc.def.comboFinisherMult ?? 1.5) : 1;
    let hitCount = 0;
    for (const e of world.hostilesOf('player')) {
      const d = Phaser.Math.Distance.Between(player.x, player.y, e.x, e.y);
      if (d > range + e.radius) continue;
      const da = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(e.y - player.y, e.x - player.x) - ctx.angle));
      if (da > arc / 2 && d > e.radius + 10) continue;
      world.damageEnemy(e, wc.makeHit({ multipliers: [mult], dirX: Math.cos(ctx.angle), dirY: Math.sin(ctx.angle), knockback: (wc.def.knockback ?? 100) * (finisher ? 1.8 : 1) }));
      hitCount++;
    }
    // Renvoi des projectiles sur le coup final
    if (finisher) {
      for (const p of world.projectilesOf('enemy')) {
        const d = Phaser.Math.Distance.Between(player.x, player.y, p.x, p.y);
        if (d > range + 20) continue;
        const da = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(p.y - player.y, p.x - player.x) - ctx.angle));
        if (da > arc / 2) continue;
        p.reflect('player', ctx.angle, wc.makeHit({ baseDamage: (p.enemyHit?.damage ?? 10) * 1.5, type: 'kinetic' }));
        p.setTexture('bullet_kinetic');
      }
    }
    // Visuel : arc lumineux
    const g = world.stage.add.graphics().setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
    const dir = wc.combo % 2 === 0 ? -1 : 1;
    const start = ctx.angle - (arc / 2) * dir;
    const end = ctx.angle + (arc / 2) * dir;
    const col = finisher ? PALETTE.magenta : PALETTE.cyan;
    g.lineStyle(14, col, 0.15);
    g.beginPath();
    g.arc(player.x, player.y, range * 0.8, Math.min(start, end), Math.max(start, end));
    g.strokePath();
    g.lineStyle(4, col, 0.9);
    g.beginPath();
    g.arc(player.x, player.y, range * 0.85, Math.min(start, end), Math.max(start, end));
    g.strokePath();
    g.lineStyle(1.5, 0xffffff, 1);
    g.beginPath();
    g.arc(player.x, player.y, range * 0.88, Math.min(start, end), Math.max(start, end));
    g.strokePath();
    world.stage.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
    world.sfx.play('melee', { pitch: finisher ? 0.7 : 1 });
    if (hitCount > 0) {
      world.fx.hitStop(finisher ? 70 : 35);
      world.fx.shake(finisher ? 5 : 2, 90);
    }
    player.lunge(ctx.angle, finisher ? 140 : 70);
  },
};

/** Dessine un éclair en zigzag entre deux points. */
export function lightning(ctx: { world: FireContext['world'] }, x1: number, y1: number, x2: number, y2: number, color: number): void {
  const { world } = ctx;
  const g = world.stage.add.graphics().setDepth(12).setBlendMode(Phaser.BlendModes.ADD);
  const pts: Phaser.Math.Vector2[] = [];
  const segs = Math.max(3, Math.round(Phaser.Math.Distance.Between(x1, y1, x2, y2) / 22));
  const nx = -(y2 - y1);
  const ny = x2 - x1;
  const nl = Math.hypot(nx, ny) || 1;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const j = i === 0 || i === segs ? 0 : world.rng.range(-12, 12);
    pts.push(new Phaser.Math.Vector2(x1 + (x2 - x1) * t + (nx / nl) * j, y1 + (y2 - y1) * t + (ny / nl) * j));
  }
  g.lineStyle(8, color, 0.2);
  g.strokePoints(pts);
  g.lineStyle(2.5, color, 1);
  g.strokePoints(pts);
  g.lineStyle(1, 0xffffff, 1);
  g.strokePoints(pts);
  world.stage.tweens.add({ targets: g, alpha: 0, duration: 140, onComplete: () => g.destroy() });
}

/** Fouet à arc : touche la cible la plus proche de la visée puis saute de proche en proche. */
const chain: Behavior = {
  fire(ctx) {
    const { world, wc, player } = ctx;
    const s = wc.stats;
    const color = DAMAGE_COLORS[s.type];
    const hit = new Set<Enemy>();
    // Cible initiale : dans un cône de 70° devant le joueur
    let best: Enemy | null = null;
    let bestScore = Infinity;
    for (const e of world.hostilesOf('player')) {
      const d = Phaser.Math.Distance.Between(player.x, player.y, e.x, e.y);
      if (d > s.range + e.radius) continue;
      const da = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(e.y - player.y, e.x - player.x) - ctx.angle));
      if (da > 35 * DEG) continue;
      if (!world.hasLineOfSight(player.x, player.y, e.x, e.y)) continue;
      const score = d + da * 200;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    world.sfx.play('zap');
    if (!best) {
      // Arc dans le vide
      const ex = ctx.x + Math.cos(ctx.angle) * s.range * 0.7;
      const ey = ctx.y + Math.sin(ctx.angle) * s.range * 0.7;
      lightning(ctx, ctx.x, ctx.y, ex, ey, color);
      return;
    }
    let fromX = ctx.x;
    let fromY = ctx.y;
    let cur: Enemy | null = best;
    let mult = 1;
    const storm = s.special === 'storm';
    const jumps = (wc.def.chainTargets ?? 3) + s.multishot + (storm ? 3 : 0);
    for (let i = 0; i < jumps && cur; i++) {
      lightning(ctx, fromX, fromY, cur.x, cur.y, color);
      hit.add(cur);
      world.damageEnemy(cur, wc.makeHit({ multipliers: [mult], knockback: 40 }));
      fromX = cur.x;
      fromY = cur.y;
      if (!storm) mult *= 1 - (wc.def.chainFalloff ?? 0.2);
      cur = world.nearestHostile(fromX, fromY, 'player', 170, hit);
    }
  },
};

const grenade: Behavior = {
  fire(ctx) {
    const { world, wc } = ctx;
    const s = wc.stats;
    const color = DAMAGE_COLORS[s.type];
    const aoe = wc.def.aoeRadius ?? 80;
    for (const a of fan(1 + s.multishot, ctx.angle, 10)) {
      world.spawnProjectile({
        team: 'player',
        texture: 'grenade',
        kind: 'grenade',
        x: ctx.x,
        y: ctx.y,
        angle: a,
        speed: s.projectileSpeed,
        range: 2000,
        fuse: wc.def.fuse ?? 0.8,
        aoe,
        color,
        hit: wc.makeHit(),
        onExpire: (p) => {
          world.explode(p.x, p.y, aoe, 'player', wc.makeHit(), color);
          if (s.special === 'cluster') {
            for (let k = 0; k < 3; k++) {
              const sa = world.rng.range(0, Math.PI * 2);
              world.spawnProjectile({
                team: 'player', texture: 'grenade', kind: 'grenade', x: p.x, y: p.y, angle: sa, speed: 260, range: 400, fuse: 0.45, aoe: aoe * 0.6, color, scale: 0.7,
                hit: wc.makeHit({ multipliers: [0.5] }),
                onExpire: (q) => world.explode(q.x, q.y, aoe * 0.6, 'player', wc.makeHit({ multipliers: [0.5] }), color),
              });
            }
          }
        },
      });
    }
    world.sfx.play('shoot', { type: 'kinetic', pitch: 0.5 });
    ctx.player.recoil(4);
  },
};

/** Flux continu : petites particules perçantes à courte portée. */
const stream: Behavior = {
  fire(ctx) {
    const { world, wc } = ctx;
    const s = wc.stats;
    const color = DAMAGE_COLORS[s.type];
    const count = 2 + s.multishot;
    for (let i = 0; i < count; i++) {
      const a = ctx.angle + world.rng.range(-s.spread / 2, s.spread / 2) * DEG;
      world.spawnProjectile({
        team: 'player',
        texture: `orb_${s.type}`,
        x: ctx.x,
        y: ctx.y,
        angle: a,
        speed: world.rng.range(420, 520),
        range: s.range * world.rng.range(0.8, 1),
        pierce: 99,
        color,
        scale: world.rng.range(0.6, 1.1),
        trail: false,
        // Les dégâts sont répartis sur les particules du tick
        hit: wc.makeHit({ multipliers: [1 / count + 0.25], cryoStacks: 1 }),
      });
    }
    world.sfx.play('shoot', { type: s.type, vol: 0.5 });
  },
};

/** Lanceur de drones : déploie un drone (3 max), sinon prolonge le plus ancien. */
const drone: Behavior = {
  fire(ctx) {
    const { world, wc, player } = ctx;
    const s = wc.stats;
    const hive = s.special === 'hive';
    const max = (wc.def.droneMax ?? 3) + s.multishot + (hive ? 2 : 0);
    const duration = (wc.def.droneDuration ?? 10) + (hive ? 5 : 0);
    const mine = player.weaponDrones.filter((d) => d.alive);
    player.weaponDrones = mine;
    if (mine.length >= max) {
      mine.sort((a, b) => a.life - b.life);
      mine[0].life = duration;
      world.fx.ring(mine[0].sprite.x, mine[0].sprite.y, 24, PALETTE.green, 200);
    } else {
      const d = new AllyDrone(world, duration, s.damage, s.type, wc.def.droneFireRate ?? 3, s.statusChance, wc.def.id, s, 40 + mine.length * 14);
      player.weaponDrones.push(d);
      world.addUpdatable(d);
    }
    world.sfx.play('skill', { pitch: 1.6, vol: 0.5 });
  },
};

export const BEHAVIORS: Record<WeaponBehavior, Behavior> = {
  projectile,
  spread,
  charge,
  melee,
  chain,
  grenade,
  stream,
  drone,
};
