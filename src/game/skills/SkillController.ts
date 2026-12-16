// Compétence active équipée : coût en énergie, temps de recharge, effets.
import Phaser from 'phaser';
import type { SkillDef, SkillId } from '../../core/defs';
import { SKILLS_BY_ID } from '../../data/skills';
import { PALETTE } from '../../theme';
import type { World } from '../systems/World';
import type { Player } from '../entities/Player';
import { Turret } from '../entities/Ally';

export class SkillController {
  def: SkillDef;
  cooldownLeft = 0;

  constructor(public id: SkillId) {
    this.def = SKILLS_BY_ID[id];
  }

  /** Temps de recharge effectif (les implants peuvent le réduire via player.skillCdMult). */
  cooldown(player: Player): number {
    return this.def.cooldown * player.skillCooldownMult;
  }

  canUse(player: Player): boolean {
    return this.cooldownLeft <= 0 && player.energy >= this.def.energyCost && player.skillLock <= 0 && !player.dead;
  }

  update(dt: number): void {
    if (this.cooldownLeft > 0) this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
  }

  tryActivate(world: World, player: Player): boolean {
    if (!this.canUse(player)) {
      world.sfx.play('deny');
      return false;
    }
    if (!this.activate(world, player)) {
      world.sfx.play('deny');
      return false;
    }
    player.energy -= this.def.energyCost;
    this.cooldownLeft = this.cooldown(player);
    world.sfx.play('skill');
    world.bus.emit('skillUsed', this);
    return true;
  }

  private activate(w: World, p: Player): boolean {
    const d = this.def;
    switch (this.id) {
      case 'deflector':
        p.deflectTimer = (d.duration ?? 2.5) * p.skillDurationMult;
        w.fx.ring(p.x, p.y, 60, PALETTE.cyan);
        return true;
      case 'shockwave': {
        const r = (d.radius ?? 180) * p.skillRadiusMult;
        for (const e of w.hostilesOf('player')) {
          const dist = Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y);
          if (dist > r + e.radius) continue;
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          w.damageEnemy(e, { baseDamage: d.damage ?? 40, type: 'kinetic', statusChance: 0, source: 'shockwave', knockback: 420, dirX: Math.cos(a), dirY: Math.sin(a) });
        }
        for (const pr of w.projectilesOf('enemy')) {
          if (Phaser.Math.Distance.Between(p.x, p.y, pr.x, pr.y) < r) {
            w.fx.burst(pr.x, pr.y, PALETTE.white, 2);
            pr.kill();
          }
        }
        w.fx.ring(p.x, p.y, r, PALETTE.cyan, 350);
        w.fx.ring(p.x, p.y, r * 0.7, PALETTE.magenta, 250);
        w.fx.shake(8, 200);
        w.fx.hitStop(50);
        w.sfx.play('explosion', { pitch: 1.4, vol: 0.7 });
        return true;
      }
      case 'cloak':
        p.cloakTimer = (d.duration ?? 4) * p.skillDurationMult;
        p.forceCritNext = true;
        w.fx.burst(p.x, p.y, PALETTE.violet, 14);
        return true;
      case 'overdrive':
        p.overdriveTimer = (d.duration ?? 6) * p.skillDurationMult;
        w.fx.ring(p.x, p.y, 70, PALETTE.yellow);
        return true;
      case 'hack': {
        // Cible : ennemi le plus proche du viseur (non boss, visible)
        let best = null;
        let bestD = 140;
        for (const e of w.hostilesOf('player')) {
          if (e.isBoss || e.cloaked) continue;
          const dd = Phaser.Math.Distance.Between(p.aimWorldX, p.aimWorldY, e.x, e.y);
          if (dd < bestD) {
            bestD = dd;
            best = e;
          }
        }
        if (!best) {
          w.fx.floatText(p.aimWorldX, p.aimWorldY, 'AUCUNE CIBLE', PALETTE.grey, 12);
          return false;
        }
        best.team = 'player';
        best.hackTimer = (best.isElite ? 4 : d.duration ?? 8) * p.skillDurationMult;
        best.ai = { mode: 'move', t: 0, group: best.ai.group };
        w.fx.ring(best.x, best.y, 50, PALETTE.green);
        w.fx.floatText(best.x, best.y - 24, 'PIRATÉ', PALETTE.green, 14);
        w.sfx.play('glitch');
        return true;
      }
      case 'turret': {
        const t = new Turret(w, p.x + Math.cos(p.aimAngle) * 30, p.y + Math.sin(p.aimAngle) * 30, (d.duration ?? 12) * p.skillDurationMult, d.damage ?? 8);
        w.addUpdatable(t);
        return true;
      }
    }
    return false;
  }
}
