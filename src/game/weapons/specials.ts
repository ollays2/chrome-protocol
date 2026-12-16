// Effets uniques déclenchés par événements (légendaires et prototypes).
import Phaser from 'phaser';
import { DAMAGE_COLORS, PALETTE } from '../../theme';
import type { World, HitSpec } from '../systems/World';
import type { WeaponController } from './WeaponController';
import type { Enemy } from '../entities/Enemy';
import { BEHAVIORS } from './behaviors';

export function registerWeaponSpecials(w: World): void {
  const counters = new WeakMap<WeaponController, number>();

  w.bus.on('weaponFired', (wc: WeaponController) => {
    const s = wc.stats.special;
    if (!s) return;
    const p = w.player;
    const a = p.aimAngle;
    const x = p.x + Math.cos(a) * 22;
    const y = p.y + Math.sin(a) * 22;
    switch (s) {
      case 'meltdown': {
        const n = (counters.get(wc) ?? 0) + 1;
        counters.set(wc, n % 8);
        if (n % 8 === 0) {
          w.spawnProjectile({
            team: 'player', texture: 'orb_plasma', kind: 'grenade', x, y, angle: a, speed: 600, range: 900, fuse: 1.2, aoe: 80,
            color: DAMAGE_COLORS.plasma, scale: 1.6, hit: wc.makeHit({ multipliers: [3] }),
            onExpire: (pr) => w.explode(pr.x, pr.y, 80, 'player', wc.makeHit({ multipliers: [3] }), DAMAGE_COLORS.plasma),
          });
        }
        break;
      }
      case 'severance':
        w.spawnProjectile({
          team: 'player', texture: 'bullet_kinetic', x, y, angle: a, speed: 700, range: 380, pierce: 99, scale: 2.2,
          color: PALETTE.magenta, hit: wc.makeHit({ multipliers: [0.6] }),
        });
        break;
      case 'echo':
        if (w.rng.chance(0.25) && wc.def.behavior !== 'charge') {
          w.stage.time.delayedCall(120, () => {
            if (p.dead) return;
            BEHAVIORS[wc.def.behavior].fire({ world: w, player: p, wc, angle: p.aimAngle, x: p.x + Math.cos(p.aimAngle) * 22, y: p.y + Math.sin(p.aimAngle) * 22 });
          });
        }
        break;
    }
  });

  w.bus.on('enemyKilled', (e: Enemy, hit: HitSpec | null) => {
    const s = hit?.weapon?.special;
    if (!s || e.team !== 'enemy') return;
    switch (s) {
      case 'vampiric':
        w.player.heal(3, w);
        break;
      case 'chain_reaction':
        w.explode(e.x, e.y, 80, 'player', { baseDamage: e.maxHp * 0.25, type: 'thermal', statusChance: 0.3, source: hit!.source, noProc: true }, PALETTE.orange);
        break;
      case 'shatter':
        if (e.status.frozen > 0 || e.status.cryoStacks >= 3) {
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            w.spawnProjectile({ team: 'player', texture: 'bullet_cryo', x: e.x, y: e.y, angle: a, speed: 600, range: 260, pierce: 2, color: DAMAGE_COLORS.cryo, hit: { ...hit!, multipliers: [0.8], noProc: true } });
          }
          w.sfx.play('freeze');
        }
        break;
      case 'singularity':
        spawnSingularity(w, e.x, e.y, hit!);
        break;
    }
  });
}

function spawnSingularity(w: World, x: number, y: number, hit: HitSpec): void {
  const img = w.stage.add.image(x, y, 'glow').setTint(PALETTE.violet).setBlendMode(Phaser.BlendModes.ADD).setDepth(12).setScale(0.2);
  const ring = w.stage.add.image(x, y, 'ring').setTint(PALETTE.magenta).setBlendMode(Phaser.BlendModes.ADD).setDepth(12).setScale(0.8);
  let t = 1.5;
  let tick = 0;
  w.sfx.play('glitch');
  w.addUpdatable({
    update: (dt) => {
      t -= dt;
      tick -= dt;
      img.setScale(0.6 + Math.sin(t * 20) * 0.1);
      ring.setRotation(ring.rotation - dt * 8).setScale(0.4 + t * 0.4);
      for (const e of w.hostilesOf('player')) {
        const d = Phaser.Math.Distance.Between(x, y, e.x, e.y);
        if (d > 160 || e.isBoss) continue;
        const kb = e.getData('kb') as { x: number; y: number } | undefined;
        if (kb) {
          kb.x += ((x - e.x) / (d || 1)) * 900 * dt;
          kb.y += ((y - e.y) / (d || 1)) * 900 * dt;
        }
        if (tick <= 0 && d < 70) w.damageEnemy(e, { ...hit, baseDamage: hit.baseDamage * 0.5, noProc: true, canCrit: false });
      }
      if (tick <= 0) tick = 0.25;
      if (t <= 0) {
        img.destroy();
        ring.destroy();
        return false;
      }
      return true;
    },
    destroy: () => {
      img.destroy();
      ring.destroy();
    },
  });
}
