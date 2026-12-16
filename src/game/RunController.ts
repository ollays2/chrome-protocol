// Chef d'orchestre d'une run : fait le lien entre l'état sérialisable (RunState),
// la méta-progression et les scènes. Version initiale : salle de test en boucle.
import type Phaser from 'phaser';
import type { RunState } from '../core/run/runState';
import { createRunState } from '../core/run/runState';
import { makeWeaponItem } from '../core/loot/items';
import { computePlayerStats } from '../core/run/playerStats';
import type { RoomScene } from '../scenes/RoomScene';
import type { Player } from './entities/Player';
import type { Enemy } from './entities/Enemy';
import type { HitSpec } from './systems/World';
import { WeaponController } from './weapons/WeaponController';
import { SkillController } from './skills/SkillController';
import { session } from './session';
import { randomSeed } from '../core/rng';

let instance: RunController | null = null;

export class RunController {
  state: RunState | null = null;

  static get(): RunController {
    if (!instance) instance = new RunController();
    return instance;
  }

  /** Crée une run de test (étape a–c) si aucune n'est en cours. */
  ensureRun(): RunState {
    if (!this.state) {
      this.state = createRunState({
        seed: session.debug.seed ?? randomSeed(),
        protocolId: 'assault',
        primary: makeWeaponItem('laser_pistol'),
        secondary: makeWeaponItem('flechette_shotgun'),
        skill: 'shockwave',
        maxHp: 100,
        implantSlots: 3,
        implantRerolls: 0,
        revives: 0,
        alertLevel: 0,
      });
      session.run = this.state;
    }
    return this.state;
  }

  setupPlayer(_scene: RoomScene, player: Player): void {
    const run = this.ensureRun();
    const stats = computePlayerStats({ armor: run.armor });
    player.init(stats);
    player.hp = Math.min(stats.maxHp, run.hp);
    player.weapons = [run.primary ? new WeaponController(run.primary) : null, run.secondary ? new WeaponController(run.secondary) : null];
    player.skill = run.skill ? new SkillController(run.skill) : null;
    player.revives = run.revives;
  }

  hasSynergy(_tag: string): boolean {
    return false;
  }

  healDropMult(): number {
    return 1;
  }

  healMult(): number {
    return 1;
  }

  creditMult(): number {
    return 1;
  }

  startBoss(scene: RoomScene, _bossId: string): void {
    // Provisoire : un mech élite en guise de boss
    const e = scene.spawnEnemy('heavy_mech', scene.arena.width / 2, scene.arena.height / 3, { boss: true });
    scene.bossEnemy = e;
  }

  onRoomStart(_scene: RoomScene): void {}

  onRoomUpdate(_scene: RoomScene, _dt: number): void {}

  onEnemySpawned(_scene: RoomScene, _e: Enemy): void {}

  onEnemyKilled(scene: RoomScene, e: Enemy, _hit: HitSpec | null): void {
    if (e === scene.bossEnemy) scene.onCleared();
  }

  onRoomCleared(scene: RoomScene): void {
    scene.openExit();
  }

  onRoomExit(scene: RoomScene): void {
    this.persistPlayer(scene.player);
    const st = this.state!;
    st.step++;
    scene.scene.restart({ kind: 'test', sector: Math.min(4, 1 + Math.floor(st.step / 3)), seed: `${st.seed}-${st.step}` });
  }

  onPlayerDeath(scene: RoomScene, _cause: string): void {
    this.state = null;
    scene.scene.restart({ kind: 'test', sector: 1, seed: randomSeed() });
  }

  /** Recopie l'état du joueur (PV, objets) dans le RunState avant de quitter la salle. */
  persistPlayer(player: Player): void {
    const st = this.state;
    if (!st) return;
    st.hp = Math.max(1, Math.round(player.hp));
    st.primary = player.weapons[0]?.item ?? null;
    st.secondary = player.weapons[1]?.item ?? null;
  }

  sceneRef?: Phaser.Scene;

  hudImplantsText(): string {
    return '';
  }

  hudHint(_room: RoomScene): string {
    return '';
  }

  minimapExtra(): ((g: Phaser.GameObjects.Graphics, x: number, y: number) => void) | null {
    return null;
  }
}
