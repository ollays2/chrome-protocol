// Effets des implants et des synergies dans la couche de jeu.
// Les bonus purement statistiques sont gérés par core/implants ; ici, les effets « actifs »
// branchés sur le bus d'événements de la salle.
import Phaser from 'phaser';
import type { ImplantInstance } from '../../core/run/runState';
import { activeSynergies, implantEffects } from '../../core/implants/implants';
import { applyStatus } from '../../core/combat/status';
import type { HitResult } from '../../core/combat/damage';
import type { ImplantTag } from '../../data/implants';
import { DAMAGE_COLORS, PALETTE } from '../../theme';
import type { RoomScene } from '../../scenes/RoomScene';
import type { Enemy } from '../entities/Enemy';
import type { HitSpec } from '../systems/World';
import { AllyDrone } from '../entities/Ally';

/** Facteur de dégâts des alliés invoqués par les implants, selon le secteur. */
function sectorScale(sector: number): number {
  return 1 + 0.45 * (sector - 1);
}

/** Branche les effets des implants sur une salle. Renvoie la liste des synergies actives. */
export function registerImplantEffects(room: RoomScene, implants: readonly ImplantInstance[]): Set<ImplantTag> {
  const fx = implantEffects(implants);
  const syn = new Set(activeSynergies(implants));
  const bus = room.bus;
  const player = room.player;
  const gainEnergy = (v: number) => {
    player.energy = Math.min(player.stats.maxEnergy, player.energy + v);
  };

  // --- Énergie
  const killEnergy = fx.get('kill_energy') ?? 0;
  if (killEnergy > 0) {
    bus.on('enemyKilled', (_e: Enemy, hit: HitSpec | null) => {
      if (hit) gainEnergy(4 * killEnergy);
    });
  }
  const critEnergy = (fx.get('crit_energy') ?? 0) + (syn.has('crit') ? 2 : 0);
  if (critEnergy > 0) {
    bus.on('enemyHit', (_e: Enemy, _h: HitSpec, res: HitResult) => {
      if (res.isCrit) gainEnergy(critEnergy);
    });
  }

  // --- Soin en fin de salle
  const roomHeal = fx.get('room_heal') ?? 0;
  if (roomHeal > 0) {
    bus.on('roomCleared', () => player.heal(8 * roomHeal, room));
  }

  // --- Adrénaline : bonus de dégâts après un dash
  const dashDamage = fx.get('dash_damage') ?? 0;
  let adrenalineUntil = -1;
  if (dashDamage > 0) {
    bus.on('playerDash', () => {
      adrenalineUntil = room.now + 1.5;
    });
    room.outgoingMods.push(() => (room.now < adrenalineUntil ? 1 + 0.25 * dashDamage : 1));
  }

  // --- Nano-fabricateur : drone temporaire toutes les 12 s pendant les combats
  const autoDrone = fx.get('auto_drone') ?? 0;
  if (autoDrone > 0) {
    let t = 3;
    room.addUpdatable({
      update: (dt) => {
        if (room.cleared || player.dead) return true;
        t -= dt;
        if (t <= 0) {
          t = 12;
          room.addUpdatable(new AllyDrone(room, 8, 6 * sectorScale(room.sector) * autoDrone, 'nanites', 3, 0.25, 'nanofabricator'));
        }
        return true;
      },
    });
  }

  // =========================================================================
  // Synergies
  // =========================================================================

  // Escadrille : drone permanent
  if (syn.has('drone')) {
    room.addUpdatable(new AllyDrone(room, Infinity, 9 * sectorScale(room.sector), 'plasma', 3.5, 0.1, 'escadrille', undefined, 58));
  }

  // Black-out : boucliers ennemis réduits de moitié
  if (syn.has('emp')) {
    bus.on('enemySpawned', (e: Enemy) => {
      e.maxShield = Math.round(e.maxShield * 0.5);
      e.shield = Math.min(e.shield, e.maxShield);
    });
  }

  // Zéro absolu : +50 % de dégâts sur les cibles gelées, éclatement à la mort
  if (syn.has('cryo')) {
    room.outgoingMods.push((e) => (e.status.frozen > 0 ? 1.5 : 1));
  }

  // Adrénaline (synergie vitesse) : traînée électrique pendant le dash
  if (syn.has('speed')) {
    bus.on('playerDash', () => {
      const touched = new Set<Enemy>();
      let life = 0.3;
      let tick = 0;
      room.addUpdatable({
        update: (dt) => {
          life -= dt;
          tick -= dt;
          if (tick <= 0) {
            tick = 0.03;
            room.fx.burst(player.x, player.y, DAMAGE_COLORS.emp, 2, 0.4);
            for (const e of room.enemies) {
              if (e.dead || e.team !== 'enemy' || touched.has(e)) continue;
              if (Phaser.Math.Distance.Between(e.x, e.y, player.x, player.y) < e.radius + 34) {
                touched.add(e);
                room.damageEnemy(e, { baseDamage: 14 * sectorScale(room.sector), type: 'emp', statusChance: 0.5, source: 'adrenaline', canCrit: true });
              }
            }
          }
          return life > 0;
        },
      });
    });
  }

  // Morts : Fusion, Incendie, Zéro absolu, Backdoor
  if (syn.has('plasma') || syn.has('thermal') || syn.has('cryo') || syn.has('hack')) {
    bus.on('enemyKilled', (e: Enemy, hit: HitSpec | null) => {
      if (!hit || e.team === 'player') return;
      const x = e.x;
      const y = e.y;
      // Fusion : explosion plasma (pas de réaction en chaîne infinie)
      if (syn.has('plasma') && hit.type === 'plasma' && hit.source !== 'fusion') {
        room.explode(x, y, 90, 'player', { baseDamage: e.maxHp * 0.3, type: 'plasma', statusChance: 0, source: 'fusion', canCrit: false, noProc: true }, DAMAGE_COLORS.plasma);
      }
      // Incendie : la brûlure se propage aux voisins
      if (syn.has('thermal') && e.status.burns.length > 0) {
        const dps = e.status.burns.reduce((s, b) => s + b.dps, 0);
        for (const o of room.enemies) {
          if (o.dead || o === e || o.team !== 'enemy') continue;
          if (Phaser.Math.Distance.Between(x, y, o.x, o.y) < 130) {
            applyStatus(o.status, 'thermal', dps * 10, { isBoss: o.isBoss });
            room.fx.burst(o.x, o.y, DAMAGE_COLORS.thermal, 5, 0.6);
          }
        }
        room.fx.ring(x, y, 130, DAMAGE_COLORS.thermal, 260);
      }
      // Zéro absolu : les ennemis gelés éclatent
      if (syn.has('cryo') && e.status.frozen > 0 && hit.source !== 'zero_absolu') {
        room.explode(x, y, 80, 'player', { baseDamage: e.maxHp * 0.25, type: 'cryo', statusChance: 1, cryoStacks: 2, source: 'zero_absolu', canCrit: false, noProc: true }, DAMAGE_COLORS.cryo);
      }
      // Backdoor : 10 % des ennemis tués se relèvent comme alliés pendant 6 s
      if (syn.has('hack') && !e.isElite && !e.isBoss && !e.noReward && room.rng.chance(0.1)) {
        const defId = e.def.id;
        room.time.delayedCall(250, () => {
          if (room.cleared || player.dead) return;
          const ally = room.spawnEnemy(defId, x, y, { noReward: true });
          ally.team = 'player';
          ally.hackTimer = 6.5;
          room.time.delayedCall(6000, () => {
            if (!ally.dead && ally.team === 'player') {
              ally.noReward = true;
              room.killEnemy(ally, null);
            }
          });
          ally.ai = { mode: 'move', t: 0, group: ally.ai.group };
          room.fx.ring(x, y, 40, PALETTE.green, 250);
          room.fx.floatText(x, y - 20, 'BACKDOOR', PALETTE.green, 12);
        });
      }
    });
  }

  return syn;
}
