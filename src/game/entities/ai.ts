// Comportements des ennemis. Chaque attaque dangereuse est précédée d'un signal visuel lisible.
import Phaser from 'phaser';
import { PALETTE } from '../../theme';
import type { Enemy } from './Enemy';
import type { Player } from './Player';
import type { World } from '../systems/World';

type Target = Player | Enemy;

const TAU = Math.PI * 2;

/** Cible d'un ennemi : le joueur (s'il est visible) ou un ennemi piraté plus proche ; l'inverse si l'ennemi est piraté. */
export function pickTarget(e: Enemy, w: World): Target | null {
  if (e.team === 'player') return w.nearestHostile(e.x, e.y, 'player', 900);
  const p = w.player;
  let best: Target | null = p.dead || p.cloaked ? null : p;
  let bestD = best ? Phaser.Math.Distance.Between(e.x, e.y, p.x, p.y) : Infinity;
  for (const o of w.enemies) {
    if (o.team !== 'player' || o.dead) continue;
    const d = Phaser.Math.Distance.Between(e.x, e.y, o.x, o.y);
    if (d < bestD) {
      best = o;
      bestD = d;
    }
  }
  for (const d of w.player.decoys) {
    const dd = Phaser.Math.Distance.Between(e.x, e.y, d.x, d.y);
    if (dd < bestD) {
      best = d as unknown as Target;
      bestD = dd;
    }
  }
  return best;
}

function isPlayer(t: Target | null, w: World): t is Player {
  return t === w.player;
}

/** Inflige des dégâts à la cible, quel que soit son camp. */
export function strike(_e: Enemy, w: World, t: Target, damage: number, source: string): void {
  if (isPlayer(t, w)) w.damagePlayer({ damage, source });
  else if ((t as Enemy).def) w.damageEnemy(t as Enemy, { baseDamage: damage, type: 'kinetic', statusChance: 0, source: 'hack', canCrit: false });
  else (t as unknown as { takeHit?: (d: number) => void }).takeHit?.(damage);
}

export function shoot(e: Enemy, w: World, angle: number, speed: number, damage: number, opts: { big?: boolean; range?: number } = {}): void {
  const friendly = e.team === 'player';
  w.spawnProjectile({
    team: e.team,
    texture: friendly ? 'bullet_kinetic' : opts.big ? 'enemy_bullet_big' : 'enemy_bullet',
    x: e.x + Math.cos(angle) * e.radius,
    y: e.y + Math.sin(angle) * e.radius,
    angle,
    speed,
    range: opts.range ?? 900,
    color: friendly ? PALETTE.green : PALETTE.danger,
    enemyHit: friendly ? undefined : { damage, source: e.def.name },
    hit: friendly ? { baseDamage: damage, type: 'kinetic', statusChance: 0, source: 'hack', canCrit: false } : undefined,
    trail: false,
  });
}

/** Déplacement vers un point : ligne droite si visible, sinon champ de flux (vers le joueur). */
function moveToward(e: Enemy, w: World, tx: number, ty: number, speed: number): void {
  let dx = tx - e.x;
  let dy = ty - e.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    e.setVelocity(0, 0);
    return;
  }
  if (e.team === 'enemy' && !w.hasLineOfSight(e.x, e.y, tx, ty)) {
    const f = w.flowDirection(e.x, e.y);
    if (f) {
      dx = f.x;
      dy = f.y;
    }
  }
  const len = Math.hypot(dx, dy) || 1;
  e.setVelocity((dx / len) * speed, (dy / len) * speed);
}

function steerAway(e: Enemy, tx: number, ty: number, speed: number): void {
  const a = Math.atan2(e.y - ty, e.x - tx);
  e.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed);
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function contactDamage(e: Enemy, w: World, t: Target, damage: number, interval: number): void {
  const tr = isPlayer(t, w) ? 14 : (t as Enemy).radius ?? 14;
  if (dist(e, t) < e.radius + tr + 2) {
    const last = (e.ai.lastContact as number) ?? -99;
    if (w.now - last >= interval) {
      e.ai.lastContact = w.now;
      strike(e, w, t, damage, e.def.name);
    }
  }
}

/** Point d'arrêt du rayon de visée contre les murs. */
function rayEnd(w: World, x: number, y: number, angle: number, maxLen: number): { x: number; y: number } {
  const step = 16;
  let cx = x;
  let cy = y;
  for (let l = 0; l < maxLen; l += step) {
    const nx = x + Math.cos(angle) * l;
    const ny = y + Math.sin(angle) * l;
    if (!w.isWalkable(nx, ny)) break;
    cx = nx;
    cy = ny;
  }
  return { x: cx, y: cy };
}

// ---------------------------------------------------------------------------

function swarmDrone(e: Enemy, w: World, dt: number, t: Target | null): void {
  const ai = e.ai;
  const spd = e.baseSpeed * e.speedFactor;
  if (!t) {
    e.setVelocity(e.body!.velocity.x * 0.9, e.body!.velocity.y * 0.9);
    return;
  }
  ai.orbit ??= w.rng.range(0, TAU);
  ai.orbitDir ??= w.rng.chance(0.5) ? 1 : -1;
  ai.cd ??= w.rng.range(0.8, 2);
  ai.orbit = (ai.orbit as number) + (ai.orbitDir as number) * dt * 1.2;
  const r = 170 + Math.sin(w.now * 2 + (ai.orbit as number)) * 40;
  const tx = t.x + Math.cos(ai.orbit as number) * r;
  const ty = t.y + Math.sin(ai.orbit as number) * r;
  moveToward(e, w, tx, ty, spd);
  e.setRotation(e.rotation + dt * 6);
  contactDamage(e, w, t, e.damage, 0.6);

  if (ai.mode === 'aim') {
    ai.t = (ai.t as number) - dt;
    // Signal : clignotement cyan
    w.telegraph.fillStyle(PALETTE.cyan, 0.25 + 0.5 * Math.abs(Math.sin(w.now * 30)));
    w.telegraph.fillCircle(e.x, e.y, e.radius + 6);
    if (ai.t <= 0) {
      shoot(e, w, Math.atan2(t.y - e.y, t.x - e.x), 360, e.damage);
      w.sfx.play('shoot', { type: 'emp', vol: 0.4, pitch: 1.4 });
      ai.mode = 'move';
      ai.cd = w.rng.range(1.4, 2.2) / e.attackRateMult;
    }
  } else {
    ai.cd = (ai.cd as number) - dt;
    if ((ai.cd as number) <= 0 && dist(e, t) < 320 && w.hasLineOfSight(e.x, e.y, t.x, t.y)) {
      ai.mode = 'aim';
      ai.t = 0.35;
    }
  }
}

function findCover(e: Enemy, w: World, t: Target): { x: number; y: number } | null {
  for (let i = 0; i < 10; i++) {
    const a = w.rng.range(0, TAU);
    const r = w.rng.range(60, 170);
    const x = e.x + Math.cos(a) * r;
    const y = e.y + Math.sin(a) * r;
    if (w.isWalkable(x, y) && !w.hasLineOfSight(x, y, t.x, t.y)) return { x, y };
  }
  return null;
}

function soldier(e: Enemy, w: World, dt: number, t: Target | null): void {
  const ai = e.ai;
  const spd = e.baseSpeed * e.speedFactor;
  if (!t) {
    e.setVelocity(0, 0);
    return;
  }
  ai.cd ??= w.rng.range(0.6, 1.5);
  const d = dist(e, t);
  const los = w.hasLineOfSight(e.x, e.y, t.x, t.y);
  switch (ai.mode) {
    case 'aim': {
      e.setVelocity(0, 0);
      ai.t = (ai.t as number) - dt;
      const a = Math.atan2(t.y - e.y, t.x - e.x);
      e.setRotation(a);
      const end = rayEnd(w, e.x, e.y, a, 420);
      w.telegraph.lineStyle(2, PALETTE.danger, 0.3 + 0.4 * (1 - (ai.t as number) / 0.5));
      w.telegraph.lineBetween(e.x, e.y, end.x, end.y);
      if ((ai.t as number) <= 0) {
        ai.mode = 'burst';
        ai.shots = 3;
        ai.t = 0;
      }
      break;
    }
    case 'burst': {
      e.setVelocity(0, 0);
      ai.t = (ai.t as number) - dt;
      if ((ai.t as number) <= 0) {
        const a = Math.atan2(t.y - e.y, t.x - e.x) + w.rng.range(-0.08, 0.08);
        e.setRotation(a);
        shoot(e, w, a, 430, e.damage);
        w.sfx.play('shoot', { vol: 0.35, pitch: 1.2 });
        ai.shots = (ai.shots as number) - 1;
        ai.t = 0.11;
        if ((ai.shots as number) <= 0) {
          const cover = w.rng.chance(0.6) ? findCover(e, w, t) : null;
          if (cover) {
            ai.mode = 'cover';
            ai.cx = cover.x;
            ai.cy = cover.y;
            ai.t = 1.4;
          } else {
            ai.mode = 'move';
          }
          ai.cd = w.rng.range(1.2, 2.0) / e.attackRateMult;
        }
      }
      break;
    }
    case 'cover': {
      ai.t = (ai.t as number) - dt;
      moveToward(e, w, ai.cx as number, ai.cy as number, spd);
      if (dist(e, { x: ai.cx as number, y: ai.cy as number }) < 8) e.setVelocity(0, 0);
      if ((ai.t as number) <= 0) ai.mode = 'move';
      break;
    }
    default: {
      ai.mode = 'move';
      ai.cd = (ai.cd as number) - dt;
      const ideal = 280;
      if (!los || d > ideal + 80) moveToward(e, w, t.x, t.y, spd);
      else if (d < ideal - 100) steerAway(e, t.x, t.y, spd * 0.8);
      else {
        // Pas chassés latéraux
        ai.strafe ??= w.rng.chance(0.5) ? 1 : -1;
        const a = Math.atan2(t.y - e.y, t.x - e.x) + (Math.PI / 2) * (ai.strafe as number);
        e.setVelocity(Math.cos(a) * spd * 0.5, Math.sin(a) * spd * 0.5);
        if (w.rng.chance(dt * 0.5)) ai.strafe = -(ai.strafe as number);
      }
      e.setRotation(Math.atan2(t.y - e.y, t.x - e.x));
      if ((ai.cd as number) <= 0 && los && d < 520) {
        ai.mode = 'aim';
        ai.t = 0.5;
        w.sfx.play('telegraph', { vol: 0.5 });
      }
    }
  }
}

function sniper(e: Enemy, w: World, dt: number, t: Target | null): void {
  const ai = e.ai;
  const spd = e.baseSpeed * e.speedFactor;
  if (!t) {
    e.setVelocity(0, 0);
    return;
  }
  ai.cd ??= w.rng.range(1.5, 3);
  const d = dist(e, t);
  const aimTime = 1.2;
  switch (ai.mode) {
    case 'aim': {
      e.setVelocity(0, 0);
      e.cloaked = false;
      e.setAlpha(Math.min(1, e.alpha + dt * 3));
      ai.t = (ai.t as number) - dt;
      // Suivi de la cible jusqu'à 0,25 s avant le tir, puis verrouillage
      if ((ai.t as number) > 0.25) ai.angle = Math.atan2(t.y - e.y, t.x - e.x);
      const a = ai.angle as number;
      e.setRotation(a);
      const end = rayEnd(w, e.x, e.y, a, 1400);
      const k = 1 - (ai.t as number) / aimTime;
      const locked = (ai.t as number) <= 0.25;
      w.telegraph.lineStyle(locked ? 3 : 1 + k * 2, locked ? 0xffffff : PALETTE.violet, locked ? 0.9 : 0.25 + k * 0.5);
      w.telegraph.lineBetween(e.x, e.y, end.x, end.y);
      if ((ai.t as number) <= 0) {
        shoot(e, w, a, 1500, e.damage, { big: true, range: 1500 });
        w.sfx.play('shoot', { type: 'kinetic', vol: 0.9, pitch: 0.6 });
        w.fx.burst(e.x + Math.cos(a) * 20, e.y + Math.sin(a) * 20, PALETTE.violet, 8);
        ai.mode = 'recover';
        ai.t = 0.9;
      }
      break;
    }
    case 'recover':
      e.setVelocity(0, 0);
      ai.t = (ai.t as number) - dt;
      if ((ai.t as number) <= 0) {
        ai.mode = 'move';
        ai.cd = w.rng.range(2.2, 3.5) / e.attackRateMult;
        ai.dest = null;
      }
      break;
    default: {
      // Repositionnement camouflé
      ai.mode = 'move';
      e.cloaked = true;
      e.setAlpha(Math.max(0.1, e.alpha - dt * 2));
      if (!ai.dest || dist(e, ai.dest as { x: number; y: number }) < 10) {
        for (let i = 0; i < 12; i++) {
          const a = w.rng.range(0, TAU);
          const r = w.rng.range(380, 560);
          const x = t.x + Math.cos(a) * r;
          const y = t.y + Math.sin(a) * r;
          if (w.isWalkable(x, y) && Phaser.Geom.Rectangle.Contains(w.bounds, x, y)) {
            ai.dest = { x, y };
            break;
          }
        }
      }
      const dest = ai.dest as { x: number; y: number } | null;
      if (dest) moveToward(e, w, dest.x, dest.y, spd);
      ai.cd = (ai.cd as number) - dt;
      if ((ai.cd as number) <= 0 && d < 900 && w.hasLineOfSight(e.x, e.y, t.x, t.y)) {
        ai.mode = 'aim';
        ai.t = aimTime;
        w.sfx.play('telegraph', { vol: 0.8, pitch: 0.7 });
      }
    }
  }
}

function kamikaze(e: Enemy, w: World, dt: number, t: Target | null): void {
  const ai = e.ai;
  const spd = e.baseSpeed * e.speedFactor;
  const radius = 85;
  if (ai.mode === 'prime') {
    e.setVelocity(0, 0);
    ai.t = (ai.t as number) - dt * (e.canAct ? 1 : 0);
    const k = 1 - (ai.t as number) / 0.6;
    // Signal : cercle orange qui se remplit + clignotement
    w.telegraph.lineStyle(2, PALETTE.orange, 0.9);
    w.telegraph.strokeCircle(e.x, e.y, radius);
    w.telegraph.fillStyle(PALETTE.orange, 0.12 + 0.25 * k);
    w.telegraph.fillCircle(e.x, e.y, radius * k);
    if (Math.floor(w.now * 20) % 2 === 0) e.setTintFill(0xffffff);
    if ((ai.t as number) <= 0) {
      w.explode(e.x, e.y, radius, e.team, e.team === 'enemy' ? { damage: e.damage, source: e.def.name } : { baseDamage: e.damage, type: 'thermal', statusChance: 0, source: 'hack', canCrit: false }, PALETTE.orange);
      e.noReward = true;
      w.damageEnemy(e, { baseDamage: 99999, type: 'kinetic', statusChance: 0, source: 'self', canCrit: false, noProc: true });
    }
    return;
  }
  if (!t) {
    e.setVelocity(0, 0);
    return;
  }
  moveToward(e, w, t.x, t.y, spd);
  e.setRotation(e.rotation + dt * 8);
  if (dist(e, t) < 120) {
    ai.mode = 'prime';
    ai.t = 0.6;
    w.sfx.play('telegraph', { vol: 0.8, pitch: 1.5 });
  }
}

interface SwarmGroup {
  members: Enemy[];
  pending: number;
  timer: number;
  lastTick: number;
}

export function createSwarmGroup(): SwarmGroup {
  return { members: [], pending: 0, timer: 0, lastTick: -1 };
}

/** Appelé à la mort d'un nanobot : lance le minuteur de reformation. */
export function onNanobotDeath(e: Enemy): void {
  const g = e.ai.group as SwarmGroup | undefined;
  if (!g) return;
  g.members = g.members.filter((m) => m !== e);
  if (e.noReward) return;
  g.pending++;
  g.timer = 4;
}

function nanobot(e: Enemy, w: World, dt: number, t: Target | null): void {
  const ai = e.ai;
  const g = ai.group as SwarmGroup | undefined;
  const spd = e.baseSpeed * e.speedFactor;
  // Le premier survivant gère la reformation du groupe (une fois par frame)
  if (g && g.members[0] === e && g.lastTick !== w.now) {
    g.lastTick = w.now;
    if (g.pending > 0) {
      g.timer -= dt;
      if (g.timer <= 0) {
        const n = Math.min(g.pending, 6);
        g.pending -= n;
        g.timer = 4;
        for (let i = 0; i < n; i++) {
          const ne = w.spawnEnemy('nanobot_swarm', e.x + w.rng.range(-12, 12), e.y + w.rng.range(-12, 12), { noReward: true });
          ne.ai.group = g;
          g.members.push(ne);
        }
        w.fx.burst(e.x, e.y, 0x7dff4a, 10);
      }
    }
  }
  if (!t) {
    e.setVelocity(0, 0);
    return;
  }
  ai.off ??= w.rng.range(0, TAU);
  const wob = (ai.off as number) + w.now * 3;
  const tx = t.x + Math.cos(wob) * 30;
  const ty = t.y + Math.sin(wob) * 30;
  moveToward(e, w, tx, ty, spd);
  e.setRotation(e.rotation + dt * 10);
  contactDamage(e, w, t, e.damage, 0.5);
}

function hacker(e: Enemy, w: World, dt: number, t: Target | null): void {
  const ai = e.ai;
  const spd = e.baseSpeed * e.speedFactor;
  if (!t) {
    e.setVelocity(0, 0);
    return;
  }
  ai.cd ??= w.rng.range(2, 4);
  const d = dist(e, t);
  const los = w.hasLineOfSight(e.x, e.y, t.x, t.y);
  e.setRotation(e.rotation + dt * 2);
  if (ai.mode === 'channel') {
    e.setVelocity(0, 0);
    ai.t = (ai.t as number) - dt;
    const k = 1 - (ai.t as number) / 1.5;
    // Signal : anneau violet qui se referme + faisceau vers la cible
    w.telegraph.lineStyle(3, PALETTE.magenta, 0.8);
    w.telegraph.strokeCircle(e.x, e.y, 60 - 40 * k);
    w.telegraph.lineStyle(1 + k * 3, PALETTE.magenta, 0.2 + 0.5 * k);
    w.telegraph.lineBetween(e.x, e.y, t.x, t.y);
    if (!los || d > 650) {
      // Interrompu : ligne de vue coupée
      ai.mode = 'move';
      ai.cd = 2;
      w.fx.floatText(e.x, e.y - 20, 'INTERROMPU', PALETTE.grey, 12);
      return;
    }
    if ((ai.t as number) <= 0) {
      if (isPlayer(t, w)) {
        w.player.lockSkill(4);
        w.fx.floatText(t.x, t.y - 30, 'COMPÉTENCE PIRATÉE', PALETTE.magenta, 14);
        w.sfx.play('glitch');
      } else {
        (t as Enemy).status.stunned = 2;
      }
      ai.mode = 'move';
      ai.cd = w.rng.range(5, 7) / e.attackRateMult;
    }
    return;
  }
  ai.cd = (ai.cd as number) - dt;
  if (d < 280) steerAway(e, t.x, t.y, spd);
  else if (d > 460 || !los) moveToward(e, w, t.x, t.y, spd);
  else {
    const a = Math.atan2(t.y - e.y, t.x - e.x) + Math.PI / 2;
    e.setVelocity(Math.cos(a) * spd * 0.4, Math.sin(a) * spd * 0.4);
  }
  if ((ai.cd as number) <= 0 && los && d < 600) {
    ai.mode = 'channel';
    ai.t = 1.5;
    w.sfx.play('telegraph', { vol: 0.7, pitch: 0.5 });
  }
}

interface MissileMark {
  x: number;
  y: number;
  until: number;
}

/** Salve de missiles : cercles au sol pendant le vol (signal), explosion à l'arrivée. */
export function fireMissiles(e: Enemy, w: World, targets: { x: number; y: number }[], damage: number, radius = 50, flight = 1.0): void {
  const marks = (e.ai.marks as MissileMark[]) ?? [];
  e.ai.marks = marks;
  targets.forEach((tg, i) => {
    const angle = Math.atan2(tg.y - e.y, tg.x - e.x) + (i % 2 === 0 ? -1 : 1) * 0.9;
    const distance = Math.hypot(tg.x - e.x, tg.y - e.y);
    const speed = Math.max(220, distance / flight);
    marks.push({ x: tg.x, y: tg.y, until: w.now + flight + 0.6 });
    w.spawnProjectile({
      team: e.team,
      texture: 'missile',
      kind: 'missile',
      x: e.x,
      y: e.y,
      angle,
      speed,
      range: 3000,
      targetX: tg.x,
      targetY: tg.y,
      turnRate: 5,
      color: PALETTE.orange,
      trail: true,
      onExpire: (p) => {
        w.explode(p.x, p.y, radius, e.team, e.team === 'enemy' ? { damage, source: e.displayName } : { baseDamage: damage, type: 'thermal', statusChance: 0, source: 'hack', canCrit: false }, PALETTE.orange);
      },
    });
  });
  w.sfx.play('shoot', { type: 'plasma', pitch: 0.5 });
}

/** Dessine les cercles des missiles en vol (à appeler chaque frame). */
export function drawMissileMarks(e: Enemy, w: World, radius = 50): void {
  const marks = e.ai.marks as MissileMark[] | undefined;
  if (!marks) return;
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    if (w.now > m.until) {
      marks.splice(i, 1);
      continue;
    }
    w.telegraph.lineStyle(2, PALETTE.orange, 0.8);
    w.telegraph.strokeCircle(m.x, m.y, radius);
    w.telegraph.fillStyle(PALETTE.orange, 0.12 + 0.1 * Math.sin(w.now * 20));
    w.telegraph.fillCircle(m.x, m.y, radius);
  }
}

/** Charge en ligne : appel pendant la phase « charge ». Renvoie true quand la charge se termine. */
export function chargeStep(e: Enemy, w: World, dt: number, t: Target | null, speed: number, damage: number): boolean {
  const ai = e.ai;
  const a = ai.angle as number;
  e.setVelocity(Math.cos(a) * speed * e.speedFactor, Math.sin(a) * speed * e.speedFactor);
  ai.t = (ai.t as number) - dt;
  if (w.rng.chance(0.5)) w.fx.burst(e.x, e.y, PALETTE.orange, 1, 0.3);
  if (t && dist(e, t) < e.radius + 18 && !ai.hitDone) {
    ai.hitDone = true;
    strike(e, w, t, damage, e.displayName);
    if (isPlayer(t, w)) w.player.knockback(Math.cos(a) * 500, Math.sin(a) * 500);
    w.fx.shake(6, 150);
  }
  const body = e.body as Phaser.Physics.Arcade.Body;
  const blocked = !body.blocked.none;
  if ((ai.t as number) <= 0 || blocked) {
    if (blocked) {
      w.fx.shake(5, 120);
      w.fx.burst(e.x, e.y, PALETTE.yellow, 12);
      w.sfx.play('explosion', { vol: 0.4, pitch: 1.5 });
    }
    e.setVelocity(0, 0);
    return true;
  }
  return false;
}

export function drawChargeLine(e: Enemy, w: World, angle: number, k: number, width: number, length = 520): void {
  const end = rayEnd(w, e.x, e.y, angle, length);
  w.telegraph.fillStyle(PALETTE.orange, 0.1 + 0.25 * k);
  const nx = -Math.sin(angle) * width;
  const ny = Math.cos(angle) * width;
  w.telegraph.fillPoints([
    new Phaser.Math.Vector2(e.x + nx, e.y + ny),
    new Phaser.Math.Vector2(end.x + nx, end.y + ny),
    new Phaser.Math.Vector2(end.x - nx, end.y - ny),
    new Phaser.Math.Vector2(e.x - nx, e.y - ny),
  ], true);
  w.telegraph.lineStyle(2, PALETTE.orange, 0.8);
  w.telegraph.lineBetween(e.x, e.y, end.x, end.y);
}

function mech(e: Enemy, w: World, dt: number, t: Target | null): void {
  const ai = e.ai;
  const spd = e.baseSpeed * e.speedFactor;
  drawMissileMarks(e, w);
  if (!t) {
    e.setVelocity(0, 0);
    return;
  }
  ai.cd ??= 2;
  const d = dist(e, t);
  switch (ai.mode) {
    case 'windup': {
      e.setVelocity(0, 0);
      ai.t = (ai.t as number) - dt;
      const k = 1 - (ai.t as number) / 1.0;
      drawChargeLine(e, w, ai.angle as number, k, e.radius);
      if ((ai.t as number) <= 0) {
        ai.mode = 'charge';
        ai.t = 0.8;
        ai.hitDone = false;
        w.sfx.play('dash', { pitch: 0.4 });
      }
      break;
    }
    case 'charge':
      if (chargeStep(e, w, dt, t, 560, e.damage)) {
        ai.mode = 'move';
        ai.cd = w.rng.range(1.5, 2.5) / e.attackRateMult;
      }
      break;
    case 'missiles':
      e.setVelocity(0, 0);
      ai.t = (ai.t as number) - dt;
      if ((ai.t as number) <= 0) {
        const pts = [];
        for (let i = 0; i < 4; i++) {
          pts.push({ x: t.x + w.rng.range(-90, 90), y: t.y + w.rng.range(-90, 90) });
        }
        fireMissiles(e, w, pts, e.damage * 0.67);
        ai.mode = 'move';
        ai.cd = w.rng.range(2, 3) / e.attackRateMult;
      }
      break;
    default:
      ai.mode = 'move';
      moveToward(e, w, t.x, t.y, spd);
      e.setRotation(Phaser.Math.Angle.RotateTo(e.rotation, Math.atan2(t.y - e.y, t.x - e.x), dt * 2));
      contactDamage(e, w, t, e.damage * 0.5, 1);
      ai.cd = (ai.cd as number) - dt;
      if ((ai.cd as number) <= 0) {
        const los = w.hasLineOfSight(e.x, e.y, t.x, t.y);
        if (los && d < 450 && w.rng.chance(0.55)) {
          ai.mode = 'windup';
          ai.t = 1.0;
          ai.angle = Math.atan2(t.y - e.y, t.x - e.x);
          e.setRotation(ai.angle as number);
          w.sfx.play('telegraph', { pitch: 0.4 });
        } else {
          ai.mode = 'missiles';
          ai.t = 0.4;
        }
      }
  }
}

const AI_TABLE: Record<string, (e: Enemy, w: World, dt: number, t: Target | null) => void> = {
  swarmDrone,
  soldier,
  sniper,
  kamikaze,
  nanobot,
  hacker,
  mech,
};

export function updateEnemyAi(e: Enemy, w: World, dt: number): void {
  if (e.ai.mode === 'spawn') {
    // Apparition : courte matérialisation sans attaquer
    e.ai.t += dt;
    e.setAlpha(Math.min(1, e.ai.t / 0.5));
    e.setVelocity(0, 0);
    if (e.ai.t >= 0.5) {
      e.ai.mode = 'move';
      e.ai.t = 0;
    }
    return;
  }
  if (!e.canAct) {
    e.setVelocity(0, 0);
    return;
  }
  const t = pickTarget(e, w);
  // Élite invocatrice
  const summon = e.eliteMods.find((m) => m.summon)?.summon;
  if (summon && e.team === 'enemy') {
    e.summonTimer -= dt;
    if (e.summonTimer <= 0) {
      e.summonTimer = summon.interval;
      for (let i = 0; i < summon.count; i++) {
        const a = w.rng.range(0, TAU);
        w.spawnEnemy(summon.enemyId, e.x + Math.cos(a) * 40, e.y + Math.sin(a) * 40, { noReward: true });
      }
      w.fx.ring(e.x, e.y, 60, PALETTE.magenta);
    }
  }
  const fn = AI_TABLE[e.def.ai];
  fn?.(e, w, dt, t);
}
