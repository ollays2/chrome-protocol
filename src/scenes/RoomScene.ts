// Scène de combat : une salle, ses vagues, ses pièges. Implémente le contrat World.
import Phaser from 'phaser';
import { Rng } from '../core/rng';
import { TILE, generateRoom, type RoomLayout } from '../core/map/roomGen';
import { generateWaves, type Wave } from '../core/map/waves';
import { computeHit, computePlayerDamageTaken } from '../core/combat/damage';
import { applyStatus, receiveNaniteSpread, tickStatus } from '../core/combat/status';
import type { DamageType } from '../core/types';
import { getEnemy } from '../data/enemies';
import { getSector, type SectorDef } from '../data/sectors';
import { ELITE_CORES } from '../data/eliteModifiers';
import { DAMAGE_COLORS, FONT, PALETTE, css } from '../theme';
import { settings } from '../game/settings';
import { Arena } from '../game/systems/Arena';
import { Fx } from '../game/fx/Fx';
import { sfx } from '../game/audio/Sfx';
import { InputManager, type InputSnapshot } from '../game/input/InputManager';
import { Player, PLAYER_RADIUS } from '../game/entities/Player';
import { Enemy } from '../game/entities/Enemy';
import { Projectile, type ProjectileConfig } from '../game/entities/Projectile';
import { createSwarmGroup, onNanobotDeath, updateEnemyAi } from '../game/entities/ai';
import type { EnemyHit, HitSpec, Team, Updatable, World } from '../game/systems/World';
import { session } from '../game/session';
import { RunController } from '../game/RunController';
import { GroundLoot } from '../game/systems/GroundLoot';
import { registerWeaponSpecials } from '../game/weapons/specials';
import { DAMAGE_TYPES } from '../core/types';
import { startBoss } from '../game/bosses/bosses';
import { Ambience } from '../game/fx/Ambience';

export type RoomKind = 'combat' | 'elite' | 'boss' | 'test' | 'calm';

export interface RoomSceneData {
  kind: RoomKind;
  sector: number;
  seed: string;
  /** Profondeur dans le secteur (0..1). */
  depth?: number;
  layout?: RoomLayout;
  waves?: Wave[];
  bossId?: string;
}

interface Pickup {
  img: Phaser.GameObjects.Image;
  kind: 'credit' | 'health' | 'core' | 'scrap';
  value: number;
  vx: number;
  vy: number;
  age: number;
}

export class RoomScene extends Phaser.Scene implements World {
  // --- World
  player!: Player;
  enemies: Enemy[] = [];
  rng!: Rng;
  fx!: Fx;
  sfx = sfx;
  telegraph!: Phaser.GameObjects.Graphics;
  time_ = 0;
  sector = 1;
  bounds!: Phaser.Geom.Rectangle;
  bus = new Phaser.Events.EventEmitter();

  // --- Interne
  data_!: RoomSceneData;
  sectorDef!: SectorDef;
  arena!: Arena;
  input_!: InputManager;
  private projectiles!: Phaser.Physics.Arcade.Group;
  private enemyGroup!: Phaser.Physics.Arcade.Group;
  private updatables: Updatable[] = [];
  private pickups: Pickup[] = [];
  waves: Wave[] = [];
  waveIndex = -1;
  private waveDelay = 0;
  cleared = false;
  locked = false;
  private crosshair!: Phaser.GameObjects.Image;
  private lastInput!: InputSnapshot;
  private healWindow = { t: 0, amount: 0 };
  private trapTick = new Map<object, number>();
  private exitZone: Phaser.Geom.Rectangle | null = null;
  private exitGfx!: Phaser.GameObjects.Graphics;
  private paused = false;
  private debugGfx?: Phaser.GameObjects.Graphics;
  /** Modificateurs de dégâts sortants (implants, synergies). */
  outgoingMods: ((e: Enemy, hit: HitSpec) => number)[] = [];
  /** Multiplicateur des dégâts subis par le joueur. */
  incomingMult = 1;
  bossEnemy: Enemy | null = null;
  /** Logique de boss (scripts de phase) mise à jour chaque frame. */
  bossScript: Updatable | null = null;
  run!: RunController;
  private ended = false;
  loot!: GroundLoot;
  private ambience!: Ambience;

  constructor() {
    super('Room');
  }

  get stage(): Phaser.Scene {
    return this;
  }

  get now(): number {
    return this.time_;
  }

  init(data: RoomSceneData): void {
    this.data_ = data;
    this.enemies = [];
    this.updatables = [];
    this.pickups = [];
    this.waveIndex = -1;
    this.waveDelay = 0.6;
    this.cleared = false;
    this.locked = false;
    this.time_ = 0;
    this.bus = new Phaser.Events.EventEmitter();
    this.outgoingMods = [];
    this.incomingMult = 1;
    this.bossEnemy = null;
    this.bossScript = null;
    this.exitZone = null;
    this.paused = false;
    this.ended = false;
    this.trapTick = new Map();
  }

  create(): void {
    const d = this.data_;
    this.sector = d.sector;
    this.sectorDef = getSector(d.sector);
    this.rng = new Rng(d.seed + '|combat');
    const layoutRng = new Rng(d.seed + '|layout');
    const kindForLayout = d.kind === 'boss' ? 'boss' : d.kind === 'calm' ? 'calm' : 'combat';
    const layout = d.layout ?? generateRoom(kindForLayout, layoutRng);
    this.arena = new Arena(this, layout, this.sectorDef, layoutRng);
    this.bounds = new Phaser.Geom.Rectangle(0, 0, this.arena.width, this.arena.height);
    this.fx = new Fx(this);
    this.telegraph = this.add.graphics().setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
    this.exitGfx = this.add.graphics().setDepth(1.6);
    this.input_ = new InputManager(this);

    this.projectiles = this.physics.add.group({ classType: Projectile, maxSize: 900, runChildUpdate: false });
    this.enemyGroup = this.physics.add.group({ classType: Enemy, runChildUpdate: false });

    // Joueur
    const start = this.arena.tileCenter(layout.playerStart.col, layout.playerStart.row);
    this.player = new Player(this, start.x, start.y, 'player');
    this.add.existing(this.player);
    this.physics.add.existing(this.player);
    this.run = RunController.get();
    this.run.setupPlayer(this, this.player);

    // Collisions physiques
    this.physics.add.collider(this.player, this.arena.walls);
    this.physics.add.collider(this.player, this.arena.covers);
    this.physics.add.collider(this.enemyGroup, this.arena.walls);
    this.physics.add.collider(this.enemyGroup, this.arena.covers);
    this.physics.add.collider(this.enemyGroup, this.enemyGroup);
    const solid = (p: unknown) => !(p as Projectile).phase;
    this.physics.add.collider(this.projectiles, this.arena.walls, (p) => this.onProjectileWall(p as Projectile, null), solid as never);
    this.physics.add.collider(this.projectiles, this.arena.covers, (p, c) => this.onProjectileWall(p as Projectile, c as Phaser.Physics.Arcade.Image), solid as never);
    this.loot = new GroundLoot(this);
    registerWeaponSpecials(this);
    this.ambience = new Ambience(this, d.sector, this.sectorDef.color, this.sectorDef.accent);
    sfx.ambience(d.sector);

    // Caméra
    const cam = this.cameras.main;
    cam.setBounds(-80, -80, this.arena.width + 160, this.arena.height + 160);
    cam.startFollow(this.player, true, 0.12, 0.12);
    cam.setBackgroundColor(0x030409);
    cam.fadeIn(300, 0, 0, 0);

    this.crosshair = this.add.image(0, 0, 'crosshair').setDepth(100).setBlendMode(Phaser.BlendModes.ADD);
    this.input.setDefaultCursor('none');

    // Contenu
    if (d.kind === 'combat' || d.kind === 'elite' || d.kind === 'test') {
      this.waves = d.waves ?? generateWaves(this.sectorDef, new Rng(d.seed + '|waves'), { elite: d.kind === 'elite', depth: d.depth });
      this.locked = true;
    } else if (d.kind === 'boss') {
      this.locked = true;
      this.run.startBoss(this, d.bossId ?? this.sectorDef.bossId);
    } else {
      this.cleared = true;
    }
    if (this.locked) sfx.play('door');

    this.run.onRoomStart(this);
    this.scene.launch('Hud');
    this.scene.bringToTop('Hud');
    if (session.debug.showHitboxes) this.debugGfx = this.add.graphics().setDepth(200);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.onShutdown());
    this.events.on(Phaser.Scenes.Events.RESUME, () => {
      this.paused = false;
      this.input_.flush();
    });
  }

  private onShutdown(): void {
    for (const u of this.updatables) u.destroy?.();
    this.updatables = [];
    for (const e of this.enemies) e.cleanup();
    this.player?.cleanup();
    this.bus.removeAllListeners();
    this.input.setDefaultCursor('default');
    // Le HUD ne survit pas à la salle (relancé par la salle suivante)
    this.scene.stop('Hud');
  }

  // =========================================================================
  // Boucle
  // =========================================================================

  update(_t: number, deltaMs: number): void {
    if (this.paused) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    const input = this.input_.poll(this.player.x, this.player.y);
    this.lastInput = input;
    this.crosshair.setPosition(input.aimWorldX, input.aimWorldY);

    if (input.pausePressed && !this.player.dead) {
      this.openPause();
      return;
    }

    // Hit-stop : l'action est gelée quelques millisecondes
    if (this.fx.hitStopLeft > 0) {
      this.fx.hitStopLeft -= deltaMs;
      this.physics.world.isPaused = true;
      return;
    }
    this.physics.world.isPaused = false;

    this.time_ += dt;
    this.ambience.update(dt);
    if (this.run.state) this.run.state.stats.time += dt;
    this.telegraph.clear();

    this.player.update(input, dt, this);
    this.arena.updateFlow(dt, this.player.x, this.player.y);

    // Ennemis
    for (const e of this.enemies) {
      if (e.dead) continue;
      this.tickEnemyStatus(e, dt);
      if (e.dead) continue;
      updateEnemyAi(e, this, dt);
      // Recul (ajouté après l'IA qui fixe la vitesse)
      const kb = e.getData('kb') as { x: number; y: number } | undefined;
      if (kb && (Math.abs(kb.x) > 1 || Math.abs(kb.y) > 1)) {
        const body = e.body as Phaser.Physics.Arcade.Body;
        body.velocity.x += kb.x;
        body.velocity.y += kb.y;
        kb.x *= Math.pow(0.0008, dt);
        kb.y *= Math.pow(0.0008, dt);
      }
      e.updateVisuals(dt, this);
    }
    this.bossScript?.update(dt);
    this.enemies = this.enemies.filter((e) => !e.dead);

    this.updateProjectiles(dt);
    for (let i = this.updatables.length - 1; i >= 0; i--) {
      if (!this.updatables[i].update(dt)) this.updatables.splice(i, 1);
    }
    this.updatePickups(dt);
    this.loot.update(dt, this.player.x, this.player.y);
    if (input.interactPressed && this.loot.near && !this.player.dead) this.run.pickUp(this, this.loot.near);
    this.updateTraps();
    this.updateWaves(dt);
    this.updateExit(input);
    this.fx.update(dt);
    this.run.onRoomUpdate(this, dt);
    if (this.debugGfx) this.drawDebug();
  }

  /** Démarre le combat de boss du secteur. */
  startBossFight(bossId: string): void {
    startBoss(this, bossId);
  }

  /** Met la salle en pause et propose un choix d'implant ; `onDone` est appelé à la fermeture. */
  openImplantChoice(onDone: () => void): void {
    if (this.ended) return;
    this.paused = true;
    this.physics.world.isPaused = true;
    this.scene.pause();
    this.scene.launch('Implant', { onDone, from: 'Room' });
    this.scene.bringToTop('Implant');
  }

  private openPause(): void {
    this.paused = true;
    this.physics.world.isPaused = true;
    this.scene.pause();
    this.scene.launch('Pause');
    this.scene.bringToTop('Pause');
  }

  // =========================================================================
  // Vagues et sortie
  // =========================================================================

  private hostileCount(): number {
    let n = 0;
    for (const e of this.enemies) if (!e.dead && e.team === 'enemy') n++;
    return n;
  }

  private updateWaves(dt: number): void {
    if (this.cleared || this.data_.kind === 'boss') return;
    if (this.hostileCount() > 0) return;
    this.waveDelay -= dt;
    if (this.waveDelay > 0) return;
    this.waveIndex++;
    if (this.waveIndex >= this.waves.length) {
      this.onCleared();
      return;
    }
    this.spawnWave(this.waves[this.waveIndex]);
    this.waveDelay = 0.8;
  }

  private spawnWave(wave: Wave): void {
    const spawns = this.arena.layout.spawns.slice();
    // Points d'apparition éloignés du joueur en priorité
    const far = this.rng.shuffle(spawns).sort((a, b) => {
      const pa = this.arena.tileCenter(a.col, a.row);
      const pb = this.arena.tileCenter(b.col, b.row);
      return Phaser.Math.Distance.Between(pb.x, pb.y, this.player.x, this.player.y) - Phaser.Math.Distance.Between(pa.x, pa.y, this.player.x, this.player.y);
    });
    let si = 0;
    for (const spec of wave) {
      const sp = far[si++ % Math.max(1, Math.min(far.length, 4))] ?? this.arena.layout.playerStart;
      const c = this.arena.tileCenter(sp.col, sp.row);
      const group = spec.enemyId === 'nanobot_swarm' ? createSwarmGroup() : null;
      for (let i = 0; i < spec.count; i++) {
        const ox = this.rng.range(-36, 36);
        const oy = this.rng.range(-36, 36);
        const x = this.arena.isWalkable(c.x + ox, c.y + oy) ? c.x + ox : c.x;
        const y = this.arena.isWalkable(c.x + ox, c.y + oy) ? c.y + oy : c.y;
        const e = this.spawnEnemy(spec.enemyId, x, y, { elite: spec.elite });
        if (group) {
          e.ai.group = group;
          group.members.push(e);
        }
      }
      this.fx.ring(c.x, c.y, 70, this.sectorDef.accent, 500);
    }
    sfx.play('telegraph', { pitch: 0.6 });
  }

  onCleared(): void {
    if (this.cleared) return;
    this.cleared = true;
    this.locked = false;
    // Les ennemis piratés s'autodétruisent
    for (const e of this.enemies) {
      if (!e.dead && e.team === 'player') {
        e.noReward = true;
        this.killEnemy(e, null);
      }
    }
    // Les crédits restants sont aspirés
    for (const p of this.pickups) p.age = 99;
    sfx.play('door');
    this.fx.floatText(this.player.x, this.player.y - 40, 'SALLE NETTOYÉE', PALETTE.cyan, 18);
    this.bus.emit('roomCleared');
    this.run.onRoomCleared(this);
  }

  /** Ouvre la sortie de la salle (appelé par le RunController une fois les récompenses réglées). */
  openExit(): void {
    const { layout } = this.arena;
    // Sortie : du côté opposé au départ du joueur
    const right = layout.playerStart.col < layout.cols / 2;
    const col = right ? layout.cols - 1 : 0;
    const row = Math.floor(layout.rows / 2);
    this.exitZone = new Phaser.Geom.Rectangle(col * TILE - (right ? 20 : -20), (row - 1) * TILE, TILE, TILE * 3);
    // On perce le mur pour la porte
    for (let r = row - 1; r <= row + 1; r++) {
      layout.tiles[r * layout.cols + col] = 0;
    }
  }

  private updateExit(input: InputSnapshot): void {
    const g = this.exitGfx;
    g.clear();
    if (!this.exitZone) return;
    const z = this.exitZone;
    const pulse = 0.5 + 0.5 * Math.sin(this.time_ * 5);
    g.fillStyle(PALETTE.cyan, 0.15 + pulse * 0.15);
    g.fillRect(z.x, z.y, z.width, z.height);
    g.lineStyle(3, PALETTE.cyan, 0.9);
    g.strokeRect(z.x, z.y, z.width, z.height);
    const near = Phaser.Geom.Rectangle.Contains(z, this.player.x, this.player.y) || Phaser.Math.Distance.Between(this.player.x, this.player.y, z.centerX, z.centerY) < 70;
    if (near && (input.interactPressed || Phaser.Geom.Rectangle.Contains(z, this.player.x, this.player.y))) {
      this.exitZone = null;
      this.leaveRoom();
    }
  }

  leaveRoom(): void {
    if (this.ended) return;
    this.ended = true;
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.time.delayedCall(260, () => this.run.onRoomExit(this));
  }

  // =========================================================================
  // World : entités
  // =========================================================================

  spawnEnemy(defId: string, x: number, y: number, opts: { elite?: string[]; boss?: boolean; noReward?: boolean } = {}): Enemy {
    const def = getEnemy(defId);
    const e = this.enemyGroup.get(x, y) as Enemy;
    e.enableBody(true, x, y, true, true);
    e.setActive(true).setVisible(true);
    e.setup(def, this.run.enemyScaling(this.sectorDef), opts.elite ?? [], opts.boss ?? false);
    e.noReward = opts.noReward ?? false;
    e.setData('kb', { x: 0, y: 0 });
    // Le pool peut réutiliser un ennemi mort encore présent dans la liste
    if (!this.enemies.includes(e)) this.enemies.push(e);
    this.bus.emit('enemySpawned', e);
    this.run.onEnemySpawned(this, e);
    return e;
  }

  hostilesOf(team: Team): Enemy[] {
    return this.enemies.filter((e) => !e.dead && e.team !== team && e.active);
  }

  nearestHostile(x: number, y: number, team: Team, maxDist = Infinity, exclude?: Set<Enemy>): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.dead || e.team === team || e.cloaked || exclude?.has(e)) continue;
      const d = Phaser.Math.Distance.Between(x, y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  isWalkable(x: number, y: number): boolean {
    return Phaser.Geom.Rectangle.Contains(this.bounds, x, y) && this.arena.isWalkable(x, y);
  }

  hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    return this.arena.hasLineOfSight(x1, y1, x2, y2);
  }

  flowDirection(x: number, y: number): { x: number; y: number } | null {
    return this.arena.flowDirection(x, y);
  }

  addUpdatable(u: Updatable): void {
    this.updatables.push(u);
  }

  playerDamageBonus(type: DamageType): number {
    const s = this.player.stats;
    return 1 + s.damagePct + (s.typeDamagePct[type] ?? 0);
  }

  // =========================================================================
  // Projectiles
  // =========================================================================

  spawnProjectile(cfg: ProjectileConfig): Projectile {
    let p = this.projectiles.get(cfg.x, cfg.y) as Projectile | null;
    if (!p) {
      // Pool plein : on recycle le plus ancien
      p = this.projectiles.getFirst(true) as Projectile;
      p.kill();
    }
    p.fire(cfg);
    (p.body as Phaser.Physics.Arcade.Body).setBounce(cfg.ricochet ? 1 : 0);
    return p;
  }

  projectilesOf(team: Team): Projectile[] {
    return (this.projectiles.getChildren() as Projectile[]).filter((p) => p.active && p.team === team);
  }

  private onProjectileWall(p: Projectile, coverImg: Phaser.Physics.Arcade.Image | null): void {
    if (!p.active) return;
    if (coverImg) {
      const cover = coverImg.getData('cover');
      if (cover) {
        const dmg = p.hit ? p.hit.baseDamage : (p.enemyHit?.damage ?? 5);
        this.arena.damageCover(cover, dmg, (x, y) => {
          this.fx.burst(x, y, this.sectorDef.accent, 16, 1.2, 'shard');
          sfx.play('explosion', { pitch: 2, vol: 0.3 });
        });
      }
    }
    if (p.kind === 'grenade' || p.kind === 'missile') {
      p.expire();
      return;
    }
    if (p.ricochetLeft > 0) {
      p.ricochetLeft--;
      const v = (p.body as Phaser.Physics.Arcade.Body).velocity;
      p.setRotation(Math.atan2(v.y, v.x));
      p.hitSet.clear();
      this.fx.burst(p.x, p.y, p.color, 3, 0.4);
      return;
    }
    this.fx.burst(p.x, p.y, p.color, 3, 0.5);
    p.kill();
  }

  private updateProjectiles(dt: number): void {
    const list = this.projectiles.getChildren() as Projectile[];
    const player = this.player;
    for (const p of list) {
      if (!p.active) continue;
      if (!p.step(dt)) continue;
      const body = p.body as Phaser.Physics.Arcade.Body;
      const x0 = p.x - body.velocity.x * dt;
      const y0 = p.y - body.velocity.y * dt;
      if (p.trail && Math.random() < 0.6) this.fx.trailAt(p.x, p.y, p.color);
      if (!Phaser.Geom.Rectangle.Contains(this.bounds, p.x, p.y)) {
        p.expire();
        continue;
      }
      const pr = Math.max(4, body.halfWidth);
      if (p.team === 'enemy') {
        // Contre le joueur
        if (!player.dead && segCircle(x0, y0, p.x, p.y, player.x, player.y, PLAYER_RADIUS + pr * 0.6)) {
          if (player.deflectTimer > 0 && p.kind !== 'missile') {
            const a = Math.atan2(p.y - player.y, p.x - player.x);
            const target = this.nearestHostile(p.x, p.y, 'player', 800);
            const ang = target ? Math.atan2(target.y - p.y, target.x - p.x) : a;
            p.reflect('player', ang, { baseDamage: (p.enemyHit?.damage ?? 10) * 1.5, type: 'emp', statusChance: 0.2, source: 'deflector' });
            p.setTexture('bullet_emp');
            this.fx.burst(p.x, p.y, PALETTE.cyan, 4);
            sfx.play('hit', { pitch: 2 });
            continue;
          }
          if (p.kind === 'missile') {
            p.expire();
            continue;
          }
          if (!player.isInvulnerable && p.enemyHit) {
            this.damagePlayer(p.enemyHit);
            p.kill();
            continue;
          }
        }
        // Contre les ennemis piratés et leurres
        for (const e of this.enemies) {
          if (e.dead || e.team !== 'player') continue;
          if (segCircle(x0, y0, p.x, p.y, e.x, e.y, e.radius + pr)) {
            this.damageEnemy(e, { baseDamage: p.enemyHit?.damage ?? 5, type: 'kinetic', statusChance: 0, source: 'hack', canCrit: false });
            p.kill();
            break;
          }
        }
        if (!p.active) continue;
        for (const d of player.decoys) {
          if (segCircle(x0, y0, p.x, p.y, d.x, d.y, 18 + pr)) {
            d.takeHit(p.enemyHit?.damage ?? 5);
            p.kill();
            break;
          }
        }
      } else {
        for (const e of this.enemies) {
          if (e.dead || e.team === 'player' || p.hitSet.has(e)) continue;
          if (!segCircle(x0, y0, p.x, p.y, e.x, e.y, e.radius + pr)) continue;
          if (p.kind === 'grenade' || p.kind === 'missile') {
            p.expire();
            break;
          }
          p.hitSet.add(e);
          if (p.hit) {
            const a = Math.atan2(body.velocity.y, body.velocity.x);
            this.damageEnemy(e, { ...p.hit, dirX: Math.cos(a), dirY: Math.sin(a) });
          }
          this.fx.burst(p.x, p.y, p.color, 3, 0.6);
          if (p.pierceLeft > 0) {
            p.pierceLeft--;
            continue;
          }
          if (p.ricochetLeft > 0) {
            // Ricochet vers l'ennemi le plus proche
            p.ricochetLeft--;
            const next = this.nearestHostile(p.x, p.y, 'player', 400, p.hitSet);
            if (next) {
              const a = Math.atan2(next.y - p.y, next.x - p.x);
              p.setRotation(a);
              body.setVelocity(Math.cos(a) * p.speed, Math.sin(a) * p.speed);
              continue;
            }
          }
          p.kill();
          break;
        }
      }
    }
  }

  // =========================================================================
  // Dégâts
  // =========================================================================

  damageEnemy(enemy: Enemy, hit: HitSpec): number {
    if (enemy.dead || !enemy.active) return 0;
    if (enemy.invulnerable) {
      if (!hit.isDot) this.fx.floatText(enemy.x, enemy.y - enemy.radius, 'IMMUNISÉ', PALETTE.grey, 11);
      return 0;
    }
    const fromPlayer = hit.source !== 'hack' && hit.source !== 'self' && hit.source !== 'env';
    const ps = this.player.stats;
    const w = hit.weapon;
    const mults = [...(hit.multipliers ?? [])];
    let damagePct = 0;
    let critChance = 0;
    let critDamage = 1.5;
    let forceCrit = hit.forceCrit ?? false;
    if (fromPlayer) {
      damagePct = ps.damagePct + (ps.typeDamagePct[hit.type] ?? 0) + (w?.damagePct ?? 0) + (hit.ally ? ps.allyDamagePct : 0);
      critChance = ps.critChance + (w?.critChance ?? 0);
      critDamage = ps.critDamage + (w?.critDamage ?? 0);
      if (w?.execute && enemy.hpRatio() < 0.3) mults.push(1 + w.execute);
      if (this.player.forceCritNext && !hit.isDot) {
        forceCrit = true;
        mults.push(2);
        this.player.forceCritNext = false;
      }
      if (!hit.noProc) for (const mod of this.outgoingMods) mults.push(mod(enemy, hit));
    }
    if (enemy.damageTakenMult !== 1) mults.push(enemy.damageTakenMult);
    if (session.debug.oneShot && fromPlayer) mults.push(1000);
    let type = hit.type;
    if (w?.special === 'glitch_rounds' && !hit.isDot && this.rng.chance(0.15)) {
      type = this.rng.pick(DAMAGE_TYPES);
      mults.push(2);
      this.fx.floatText(enemy.x, enemy.y - enemy.radius - 14, 'GLITCH', PALETTE.magenta, 11);
    }
    if (hit.canCrit === false || hit.isDot) {
      critChance = 0;
      forceCrit = false;
    }
    const res = computeHit(
      { baseDamage: hit.baseDamage, type, damagePct, multipliers: mults, critChance, critDamage, critRoll: this.rng.next(), forceCrit },
      { resistances: enemy.resistances, armor: enemy.armor, shield: enemy.shield },
    );
    enemy.shield = Math.max(0, enemy.shield - res.shieldDamage);
    enemy.hp -= res.hpDamage;
    enemy.lastHitAt = this.time_;

    // Statut
    if (!hit.isDot && hit.source !== 'self') {
      const chance = hit.statusChance + (fromPlayer ? ps.statusChance : 0);
      if (chance > 0 && this.rng.next() < chance) {
        const ev = applyStatus(enemy.status, type, Math.max(1, res.total), {
          isBoss: enemy.isBoss,
          isRobot: enemy.def.category === 'robot' || enemy.def.category === 'nano',
          cryoStacks: hit.cryoStacks,
          unlimitedNanites: this.run.hasSynergy('nanites'),
        });
        if (ev === 'frozen') {
          this.fx.floatText(enemy.x, enemy.y - enemy.radius - 10, 'GELÉ', DAMAGE_COLORS.cryo, 13);
          sfx.play('freeze');
          this.bus.emit('enemyFrozen', enemy);
        }
      }
    }

    // Recul
    if (hit.knockback && !enemy.isBoss && (enemy.body as Phaser.Physics.Arcade.Body).pushable) {
      const kb = enemy.getData('kb') as { x: number; y: number };
      const dx = hit.dirX ?? (enemy.x - this.player.x);
      const dy = hit.dirY ?? (enemy.y - this.player.y);
      const l = Math.hypot(dx, dy) || 1;
      kb.x += (dx / l) * hit.knockback;
      kb.y += (dy / l) * hit.knockback;
    }

    // Retour visuel et sonore
    if (!hit.isDot) {
      enemy.flash();
      const col = res.isCrit ? PALETTE.yellow : DAMAGE_COLORS[type];
      if (res.total > 0) this.fx.damageNumber(enemy.x, enemy.y - enemy.radius, res.total, col, res.isCrit, res.effectiveness === 'weak' ? '▲' : res.effectiveness === 'resist' ? '▼' : '');
      sfx.play(res.isCrit ? 'crit' : 'hit');
      if (res.isCrit) this.fx.hitStop(25);
      if (res.shieldDamage > 0 && enemy.shield <= 0 && enemy.maxShield > 0) {
        this.fx.ring(enemy.x, enemy.y, enemy.radius * 2, 0x48c8ff, 250);
        sfx.play('shieldBreak', { vol: 0.5 });
      }
    } else if (res.total > 0) {
      this.fx.damageNumber(enemy.x + 8, enemy.y - enemy.radius, res.total, DAMAGE_COLORS[hit.type]);
    }

    // Vol de vie (plafonné à 5 PV/s)
    if (fromPlayer && !hit.isDot) {
      const ls = (w?.lifeSteal ?? 0) + ps.lifeSteal;
      if (ls > 0) {
        if (this.time_ - this.healWindow.t > 1) this.healWindow = { t: this.time_, amount: 0 };
        const amount = Math.min(res.total * ls, 5 - this.healWindow.amount);
        if (amount > 0) {
          this.healWindow.amount += amount;
          this.player.hp = Math.min(this.player.stats.maxHp, this.player.hp + amount);
        }
      }
    }

    // Statistiques
    if (fromPlayer && this.run.state) {
      const st = this.run.state.stats;
      st.damageDealt += res.total;
      st.damageBySource[hit.source] = (st.damageBySource[hit.source] ?? 0) + res.total;
    }
    this.bus.emit('enemyHit', enemy, hit, res);

    if (enemy.hp <= 0) this.killEnemy(enemy, hit);
    return res.total;
  }

  private tickEnemyStatus(e: Enemy, dt: number): void {
    const r = tickStatus(e.status, dt);
    for (const [type, amount] of Object.entries(r.damage) as [DamageType, number][]) {
      this.damageEnemy(e, { baseDamage: amount, type, statusChance: 0, source: `dot_${type}`, isDot: true, canCrit: false, noProc: true });
      if (e.dead) return;
    }
    if (r.spread) {
      const radius = this.run.hasSynergy('nanites') ? 240 : 120;
      const other = this.nearestHostile(e.x, e.y, e.team === 'enemy' ? 'player' : 'enemy', radius, new Set([e]));
      if (other) {
        receiveNaniteSpread(other.status, r.naniteDps);
        const g = this.add.graphics().setDepth(12).setBlendMode(Phaser.BlendModes.ADD);
        g.lineStyle(2, DAMAGE_COLORS.nanites, 0.8);
        g.lineBetween(e.x, e.y, other.x, other.y);
        this.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
      }
    }
  }

  killEnemy(enemy: Enemy, hit: HitSpec | null): void {
    if (enemy.dead) return;
    enemy.dead = true;
    enemy.hp = 0;
    const color = enemy.def.color;
    const big = enemy.isElite || enemy.isBoss || enemy.def.ai === 'mech';
    this.fx.burst(enemy.x, enemy.y, color, big ? 40 : 14, big ? 1.6 : 1);
    this.fx.burst(enemy.x, enemy.y, 0xffffff, big ? 12 : 5, 0.8, 'shard');
    this.fx.flashAt(enemy.x, enemy.y, enemy.radius * 2.5, color, 160);
    if (big) {
      this.fx.shake(8, 220);
      this.fx.hitStop(70);
      sfx.play('explosion', { vol: 0.8 });
    } else {
      this.fx.shake(1.5, 60);
      sfx.play('kill');
    }

    // Élite explosive : explosion différée avec signal
    const volatile = enemy.eliteMods.find((m) => m.explodeOnDeath)?.explodeOnDeath;
    if (volatile && enemy.team === 'enemy') {
      const x = enemy.x;
      const y = enemy.y;
      const dmg = enemy.damage * volatile.damageMult + 15 * this.sectorDef.damageMult;
      let t = volatile.delay;
      this.addUpdatable({
        update: (dt) => {
          t -= dt;
          this.telegraph.lineStyle(2, PALETTE.danger, 0.9);
          this.telegraph.strokeCircle(x, y, volatile.radius);
          this.telegraph.fillStyle(PALETTE.danger, 0.15 + 0.2 * (1 - t / volatile.delay));
          this.telegraph.fillCircle(x, y, volatile.radius * (1 - t / volatile.delay));
          if (t <= 0) {
            this.explode(x, y, volatile.radius, 'enemy', { damage: dmg, source: 'Élite explosive' }, PALETTE.danger);
            return false;
          }
          return true;
        },
      });
    }

    if (enemy.def.ai === 'nanobot') onNanobotDeath(enemy);

    // Récompenses
    if (!enemy.noReward && !enemy.isBoss && hit) {
      const [lo, hi] = enemy.def.credits;
      let credits = this.rng.int(lo, hi) * (enemy.isElite ? 4 : 1);
      while (credits > 0) {
        const v = Math.min(credits, credits > 10 ? 5 : 1);
        this.dropPickup(enemy.x, enemy.y, 'credit', v);
        credits -= v;
      }
      if (this.rng.chance(0.05 * this.run.healDropMult())) this.dropPickup(enemy.x, enemy.y, 'health', 15);
      if (enemy.isElite) {
        this.dropPickup(enemy.x, enemy.y, 'core', ELITE_CORES);
        this.dropPickup(enemy.x, enemy.y, 'scrap', 10);
      }
    }
    if (this.run.state && hit && !enemy.noReward) {
      const st = this.run.state.stats;
      st.kills++;
      st.killsByEnemy[enemy.def.id] = (st.killsByEnemy[enemy.def.id] ?? 0) + 1;
      if (enemy.isElite) st.elitesKilled++;
    }
    this.bus.emit('enemyKilled', enemy, hit);
    this.run.onEnemyKilled(this, enemy, hit);

    enemy.cleanup();
    enemy.disableBody(true, true);
    enemy.setActive(false).setVisible(false);
  }

  damagePlayer(hit: EnemyHit): void {
    const p = this.player;
    if (p.dead || p.isInvulnerable || this.cleared && !this.bossEnemy) return;
    if (session.debug.invincible) return;
    const amount = hit.damage * this.incomingMult;
    const hadShield = p.shield > 0;
    const res = computePlayerDamageTaken(amount, p.stats.armor, p.shield);
    const hpBefore = p.hp;
    p.shield -= res.shieldDamage;
    p.hp -= res.hpDamage;
    p.lastHitAt = this.time_;
    p.invuln = 0.35;
    if (this.run.state) this.run.state.stats.damageTaken += res.shieldDamage + Math.min(res.hpDamage, Math.max(0, hpBefore));
    if (hadShield && p.shield <= 0) {
      sfx.play('shieldBreak');
      this.fx.ring(p.x, p.y, 50, PALETTE.shield, 250);
      this.bus.emit('shieldBroken');
    }
    if (res.hpDamage > 0) {
      sfx.play('hurt');
      this.fx.shake(6, 160);
      this.fx.hitStop(45);
      this.cameras.main.flash(120, 120, 0, 20, true);
    } else {
      sfx.play('hit', { pitch: 0.6 });
      this.fx.shake(3, 100);
    }
    this.fx.burst(p.x, p.y, res.hpDamage > 0 ? PALETTE.hp : PALETTE.shield, 8);
    this.bus.emit('playerHit', hit);
    if (p.hp <= 0) {
      p.hp = 0;
      if (p.revives > 0) {
        p.revives--;
        if (this.run.state) this.run.state.revives = p.revives;
        p.revive();
        this.fx.ring(p.x, p.y, 200, PALETTE.green, 500);
        this.fx.floatText(p.x, p.y - 40, 'CONSCIENCE RESTAURÉE', PALETTE.green, 16);
        sfx.play('levelup');
        // Onde protectrice
        for (const pr of this.projectilesOf('enemy')) pr.kill();
        return;
      }
      this.onPlayerDeath(hit.source);
    }
  }

  private onPlayerDeath(cause: string): void {
    const p = this.player;
    p.dead = true;
    p.setVelocity(0, 0);
    p.setDeadVisual();
    sfx.play('death');
    this.fx.burst(p.x, p.y, PALETTE.cyan, 50, 2);
    this.fx.burst(p.x, p.y, PALETTE.magenta, 30, 1.5, 'shard');
    this.fx.shake(14, 500);
    this.tweens.add({ targets: p, alpha: 0, scale: 2, duration: 600 });
    this.cameras.main.zoomTo(1.3, 900);
    this.deathGlitch();
    if (this.run.state) this.run.state.stats.deathCause = cause;
    this.time.delayedCall(1700, () => this.run.onPlayerDeath(this, cause));
  }

  /** Glitch de mort : tranches d'écran décalées en cyan/magenta (transfert de conscience). */
  private deathGlitch(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.graphics().setScrollFactor(0).setDepth(400);
    if (settings.reducedEffects) {
      g.fillStyle(0x000000, 0.6);
      g.fillRect(0, 0, W, H);
      return;
    }
    const label = this.add
      .text(W / 2, H / 2, 'TRANSFERT DE CONSCIENCE', { fontFamily: FONT, fontSize: '28px', color: css(PALETTE.cyan), stroke: '#05060d', strokeThickness: 5 })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(401)
      .setAlpha(0);
    let n = 0;
    this.time.addEvent({
      delay: 60,
      repeat: 20,
      callback: () => {
        n++;
        g.clear();
        g.fillStyle(0x000000, Math.min(0.75, n * 0.04));
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 6 + n; i++) {
          const y = Math.random() * H;
          const h = 2 + Math.random() * 18;
          g.fillStyle(Math.random() < 0.5 ? PALETTE.cyan : PALETTE.magenta, 0.15 + Math.random() * 0.25);
          g.fillRect((Math.random() - 0.5) * 80, y, W, h);
        }
        label.setAlpha(n > 6 ? 1 : 0).setX(W / 2 + (Math.random() - 0.5) * 14);
        label.setColor(css(Math.random() < 0.3 ? PALETTE.magenta : PALETTE.cyan));
      },
    });
  }

  explode(x: number, y: number, radius: number, team: Team, hit: HitSpec | EnemyHit, color: number): void {
    this.fx.flashAt(x, y, radius, color, 220);
    this.fx.ring(x, y, radius, color, 300);
    this.fx.burst(x, y, color, 22, 1.4);
    this.fx.burst(x, y, 0xffffff, 6, 1, 'shard');
    this.fx.shake(Math.min(10, radius / 12), 180);
    sfx.play('explosion', { vol: Math.min(1, radius / 100) });
    if (team === 'player') {
      const h = hit as HitSpec;
      for (const e of this.enemies) {
        if (e.dead || e.team === 'player') continue;
        if (Phaser.Math.Distance.Between(x, y, e.x, e.y) <= radius + e.radius) {
          this.damageEnemy(e, { ...h, dirX: e.x - x, dirY: e.y - y, knockback: h.knockback ?? 150 });
        }
      }
    } else {
      const h = hit as EnemyHit;
      if ('damage' in h) {
        const p = this.player;
        if (!p.dead && Phaser.Math.Distance.Between(x, y, p.x, p.y) <= radius + PLAYER_RADIUS) this.damagePlayer(h);
        for (const e of this.enemies) {
          if (e.dead || e.team !== 'player') continue;
          if (Phaser.Math.Distance.Between(x, y, e.x, e.y) <= radius + e.radius) {
            this.damageEnemy(e, { baseDamage: h.damage, type: 'thermal', statusChance: 0, source: 'hack', canCrit: false });
          }
        }
        for (const d of p.decoys) if (Phaser.Math.Distance.Between(x, y, d.x, d.y) <= radius + 18) d.takeHit(h.damage);
      } else {
        // Coup « allié » (ennemi piraté qui explose) : touche les ennemis
        for (const e of this.enemies) {
          if (e.dead || e.team !== 'enemy') continue;
          if (Phaser.Math.Distance.Between(x, y, e.x, e.y) <= radius + e.radius) this.damageEnemy(e, hit as HitSpec);
        }
      }
    }
    // Les explosions endommagent les couvertures
    for (const cover of [...this.arena.coverMap.values()]) {
      if (Phaser.Math.Distance.Between(x, y, cover.img.x, cover.img.y) <= radius + 24) {
        this.arena.damageCover(cover, 40, (cx, cy) => this.fx.burst(cx, cy, this.sectorDef.accent, 14, 1.2, 'shard'));
      }
    }
  }

  // =========================================================================
  // Pièges
  // =========================================================================

  private updateTraps(): void {
    const active = this.arena.updateTraps(this.time_);
    if (active.length === 0) return;
    const p = this.player;
    const dmg = (trapType: string) => (trapType === 'laser' ? 14 : 9) * this.sectorDef.damageMult * this.run.alert.trapMult;
    for (const { rect, trap } of active) {
      if (!p.dead && Phaser.Geom.Rectangle.Contains(rect, p.x, p.y)) {
        const last = this.trapTick.get(p) ?? -99;
        if (this.time_ - last > 0.6) {
          this.trapTick.set(p, this.time_);
          this.damagePlayer({ damage: dmg(trap.type), source: trap.type === 'laser' ? 'Barrière laser' : 'Sol électrifié', type: 'emp' });
        }
      }
      for (const e of this.enemies) {
        if (e.dead || e.isBoss || !Phaser.Geom.Rectangle.Contains(rect, e.x, e.y)) continue;
        const last = this.trapTick.get(e) ?? -99;
        if (this.time_ - last > 0.6) {
          this.trapTick.set(e, this.time_);
          this.damageEnemy(e, { baseDamage: dmg(trap.type) * 1.5, type: 'emp', statusChance: 0, source: 'env', canCrit: false });
        }
      }
    }
  }

  // =========================================================================
  // Ramassables
  // =========================================================================

  dropPickup(x: number, y: number, kind: Pickup['kind'], value: number): void {
    const tex = kind === 'credit' ? 'orb_emp' : kind === 'health' ? 'orb_nanites' : kind === 'core' ? 'orb_plasma' : 'orb_thermal';
    const tint = kind === 'credit' ? PALETTE.yellow : kind === 'health' ? PALETTE.green : kind === 'core' ? PALETTE.magenta : PALETTE.orange;
    const img = this.add.image(x, y, tex).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(5).setScale(kind === 'credit' ? 0.55 : 0.9);
    const a = this.rng.range(0, Math.PI * 2);
    const s = this.rng.range(80, 220);
    this.pickups.push({ img, kind, value, vx: Math.cos(a) * s, vy: Math.sin(a) * s, age: 0 });
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.age += dt;
      const d = Phaser.Math.Distance.Between(k.img.x, k.img.y, p.x, p.y);
      const magnet = k.kind === 'health' ? 70 : 150;
      if (!p.dead && (d < magnet || (k.age > 0.6 && this.cleared && k.kind !== 'health'))) {
        const a = Math.atan2(p.y - k.img.y, p.x - k.img.x);
        const sp = 300 + k.age * 400;
        k.vx = Math.cos(a) * sp;
        k.vy = Math.sin(a) * sp;
      } else {
        k.vx *= Math.pow(0.02, dt);
        k.vy *= Math.pow(0.02, dt);
      }
      k.img.x += k.vx * dt;
      k.img.y += k.vy * dt;
      k.img.setScale(k.img.scale * (1 + Math.sin(this.time_ * 8 + i) * 0.01));
      if (!p.dead && d < 22 && (k.kind !== 'health' || p.hp < p.stats.maxHp)) {
        this.collect(k);
        k.img.destroy();
        this.pickups.splice(i, 1);
      }
    }
  }

  private collect(k: Pickup): void {
    const st = this.run.state;
    switch (k.kind) {
      case 'credit':
        if (st) {
          const v = Math.round(k.value * this.run.creditMult());
          st.credits += v;
          st.stats.creditsEarned += v;
        }
        sfx.play('credits');
        break;
      case 'health':
        this.player.heal(k.value * this.run.healMult(), this);
        sfx.play('heal');
        break;
      case 'core':
        if (st) st.cores += k.value;
        this.fx.floatText(this.player.x, this.player.y - 30, `+${k.value} NOYAUX`, PALETTE.magenta, 14);
        sfx.play('pickup');
        break;
      case 'scrap':
        if (st) st.scrap += k.value;
        this.fx.floatText(this.player.x, this.player.y - 30, `+${k.value} FERRAILLE`, PALETTE.orange, 13);
        sfx.play('pickup', { pitch: 0.8 });
        break;
    }
  }

  // =========================================================================
  // Debug
  // =========================================================================

  private drawDebug(): void {
    const g = this.debugGfx!;
    g.clear();
    g.lineStyle(1, 0x00ff00, 1);
    g.strokeCircle(this.player.x, this.player.y, PLAYER_RADIUS);
    for (const e of this.enemies) {
      if (e.dead) continue;
      g.lineStyle(1, e.team === 'enemy' ? 0xff0000 : 0x00ff00, 1);
      g.strokeCircle(e.x, e.y, e.radius);
    }
    g.lineStyle(1, 0xffff00, 0.8);
    for (const p of this.projectiles.getChildren() as Projectile[]) {
      if (!p.active) continue;
      const b = p.body as Phaser.Physics.Arcade.Body;
      g.strokeCircle(b.center.x, b.center.y, b.halfWidth);
    }
  }

  get lastInputSnapshot(): InputSnapshot {
    return this.lastInput;
  }
}

/** Collision segment (x0,y0)-(x1,y1) contre un cercle. */
function segCircle(x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, r: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((cx - x0) * dx + (cy - y0) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = x0 + dx * t - cx;
  const py = y0 + dy * t - cy;
  return px * px + py * py <= r * r;
}
