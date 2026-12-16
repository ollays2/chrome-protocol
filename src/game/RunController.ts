// Chef d'orchestre d'une run : fait le lien entre l'état sérialisable (RunState),
// la méta-progression (MetaSave) et les scènes Phaser.
import Phaser from 'phaser';
import type { RunState } from '../core/run/runState';
import type { MetaSave, RunSummary } from '../core/meta/meta';
import { alertModifiers, applyRunEnd, unlockedPacks, unlockedWeapons, type AlertModifiers } from '../core/meta/meta';
import { computeRunPlayerStats, createRunFromMeta } from '../core/run/runSetup';
import { mostUsedSource } from '../core/run/runStats';
import type { Item } from '../core/loot/items';
import { rollArmor, rollWeapon, type LootContext } from '../core/loot/loot';
import { itemName } from '../core/loot/describe';
import { scrapValue } from '../core/economy/economy';
import { generateSectorMap, getNode, MAP_ROWS, type MapNode, type SectorMap } from '../core/map/sectorMap';
import { generateWaves } from '../core/map/waves';
import { activeSynergies, implantPool } from '../core/implants/implants';
import { deriveRng, randomSeed, Rng } from '../core/rng';
import type { PlayerStats, Rarity } from '../core/types';
import { getSector, type SectorDef } from '../data/sectors';
import { IMPLANTS_BY_ID, type ImplantTag } from '../data/implants';
import { WEAPONS_BY_ID } from '../data/weapons';
import { SKILLS_BY_ID } from '../data/skills';
import { PALETTE } from '../theme';
import type { RoomScene, RoomSceneData } from '../scenes/RoomScene';
import type { Player } from './entities/Player';
import type { Enemy } from './entities/Enemy';
import type { HitSpec } from './systems/World';
import type { GroundItem } from './systems/GroundLoot';
import { WeaponController } from './weapons/WeaponController';
import { SkillController } from './skills/SkillController';
import { registerImplantEffects } from './implants/effects';
import { session } from './session';
import { readMeta, writeMeta, readRun, writeRun } from './persistence';
import { sfx } from './audio/Sfx';

let instance: RunController | null = null;

/** Probabilité qu'une salle de combat nettoyée laisse tomber un objet. */
export const ROOM_ITEM_CHANCE = 0.3;

export class RunController {
  meta: MetaSave;
  state: RunState | null = null;
  /** Synergies actives dans la salle courante. */
  private synergies = new Set<ImplantTag>();
  lastSummary: RunSummary | null = null;
  /** Données du nœud en cours (type de salle). */
  private currentType: MapNode['type'] | null = null;

  private constructor() {
    this.meta = readMeta();
    if (session.debug.infiniteCores) this.meta.cores = Math.max(this.meta.cores, 99999);
    this.state = readRun();
    session.run = this.state;
  }

  static get(): RunController {
    if (!instance) instance = new RunController();
    return instance;
  }

  // =========================================================================
  // Cycle de vie
  // =========================================================================

  saveMeta(): void {
    writeMeta(this.meta);
  }

  saveRun(): void {
    writeRun(this.state);
  }

  /** Recharge la run depuis la dernière sauvegarde (entre deux salles). */
  reloadFromSave(): void {
    this.state = readRun();
    session.run = this.state;
  }

  get hasSavedRun(): boolean {
    return !!this.state && !this.state.over;
  }

  get alert(): AlertModifiers {
    return alertModifiers(this.state?.alertLevel ?? 0);
  }

  get map(): SectorMap {
    return this.state!.map as SectorMap;
  }

  get sectorDef(): SectorDef {
    return getSector(this.state?.sector ?? 1);
  }

  /** Démarre une nouvelle run depuis la Clinique. */
  startRun(scene: Phaser.Scene, seed?: string, mode: RunState['mode'] = 'normal'): void {
    const s = seed ?? session.debug.seed ?? randomSeed();
    this.state = createRunFromMeta(this.meta, s, session.debug.seed && mode === 'normal' ? 'custom' : mode);
    session.run = this.state;
    const st = this.state;
    for (const w of [st.primary, st.secondary]) if (w) this.discover('weapons', w.defId);
    for (const i of st.implants) this.discover('implants', i.id);
    this.saveRun();
    scene.scene.start('Map');
  }

  /** Abandonne la run en cours (comptée comme une mort). */
  abandonRun(scene: Phaser.Scene): void {
    if (!this.state) return;
    this.state.stats.deathCause = 'Déconnexion volontaire';
    this.endRun(scene, false);
  }

  private discover(kind: 'enemies' | 'weapons' | 'implants', id: string): void {
    const list = this.state?.discovered[kind];
    if (list && !list.includes(id)) list.push(id);
  }

  // =========================================================================
  // Carte du secteur
  // =========================================================================

  /** Entre dans un nœud de la carte. */
  enterNode(scene: Phaser.Scene, nodeId: string): void {
    const st = this.state!;
    const node = getNode(this.map, nodeId);
    if (!node) return;
    st.currentNode = nodeId;
    this.map.visited.push(nodeId);
    st.step++;
    st.shop = undefined;
    this.currentType = node.type;
    const seed = `${st.seed}|s${st.sector}|${nodeId}`;
    const depth = node.row / MAP_ROWS;
    switch (node.type) {
      case 'combat':
      case 'elite':
        scene.scene.start('Room', this.roomData(node.type, seed, depth));
        break;
      case 'boss':
        scene.scene.start('Room', { kind: 'boss', sector: st.sector, seed, bossId: this.sectorDef.bossId } satisfies RoomSceneData);
        break;
      case 'chest':
        scene.scene.start('Room', { kind: 'calm', sector: st.sector, seed } satisfies RoomSceneData);
        break;
      case 'shop':
        scene.scene.start('Shop');
        break;
      case 'workshop':
        scene.scene.start('Workshop');
        break;
      case 'event':
        scene.scene.start('Event', { seed });
        break;
    }
  }

  /** Données d'une salle de combat (vagues générées avec les modificateurs d'alerte). */
  roomData(kind: 'combat' | 'elite', seed: string, depth: number): RoomSceneData {
    const st = this.state!;
    const waves = generateWaves(this.sectorDef, new Rng(seed + '|waves'), {
      elite: kind === 'elite',
      depth,
      extraEliteMods: this.alert.extraEliteMods,
    });
    return { kind, sector: st.sector, seed, depth, waves };
  }

  /** Retour à la carte (sauvegarde entre les salles). */
  returnToMap(scene: Phaser.Scene): void {
    this.currentType = null;
    this.saveRun();
    scene.scene.start('Map');
  }

  /** Secteur terminé : Noyaux, puis secteur suivant ou victoire. */
  private completeSector(scene: Phaser.Scene): void {
    const st = this.state!;
    st.cores += this.sectorDef.coresOnClear;
    if (st.sector >= 4) {
      this.endRun(scene, true);
      return;
    }
    st.sector++;
    this.regenerateMap();
    // Petit soin entre les secteurs
    const stats = this.computeStats();
    st.hp = Math.min(stats.maxHp, st.hp + Math.round(stats.maxHp * 0.3 * this.alert.healMult));
    this.returnToMap(scene);
  }

  /** Génère la carte du secteur courant (déterministe selon la seed). */
  regenerateMap(): void {
    const st = this.state!;
    st.currentNode = null;
    st.map = generateSectorMap(st.sector, deriveRng(st.seed, 'map', st.sector), { eliteBonus: this.alert.eliteBonus });
  }

  /** Fin de run : intégration dans la méta et écran de fin. */
  endRun(scene: Phaser.Scene, victory: boolean): void {
    const st = this.state;
    if (!st) return;
    st.over = true;
    st.victory = victory;
    const best = mostUsedSource(st.stats);
    const bestName = best ? WEAPONS_BY_ID[best]?.name ?? SKILLS_BY_ID[best as keyof typeof SKILLS_BY_ID]?.name ?? best : null;
    if (victory) {
      for (const b of ['sentinel', 'swarm_queen', 'spectre', 'helix']) if (!this.meta.codex.bosses.includes(b)) this.meta.codex.bosses.push(b);
    }
    this.lastSummary = applyRunEnd(this.meta, st, victory, bestName);
    if (session.debug.infiniteCores) this.meta.cores = Math.max(this.meta.cores, 99999);
    this.saveMeta();
    this.state = null;
    session.run = null;
    writeRun(null);
    scene.scene.stop('Hud');
    scene.scene.start('End', { summary: this.lastSummary, stats: st.stats, build: st });
  }

  // =========================================================================
  // Joueur
  // =========================================================================

  computeStats(): PlayerStats {
    return computeRunPlayerStats(this.meta, this.state!);
  }

  setupPlayer(_scene: RoomScene, player: Player): void {
    const run = this.ensureRun();
    const stats = this.computeStats();
    player.init(stats);
    player.hp = Math.max(1, Math.min(stats.maxHp, run.hp));
    player.weapons = [run.primary ? new WeaponController(run.primary) : null, run.secondary ? new WeaponController(run.secondary) : null];
    player.skill = run.skill ? new SkillController(run.skill) : null;
    player.revives = run.revives;
  }

  /** Recalcule les statistiques et les armes du joueur après un changement d'équipement. */
  refreshPlayer(player: Player): void {
    const st = this.state!;
    player.applyStats(this.computeStats());
    const keep = (wc: WeaponController | null, item: typeof st.primary) => (wc && item && wc.item === item ? wc : item ? new WeaponController(item) : null);
    player.weapons = [keep(player.weapons[0], st.primary), keep(player.weapons[1], st.secondary)];
  }

  /** Run de test (accès direct à une salle en mode debug). */
  ensureRun(): RunState {
    if (!this.state) {
      this.state = createRunFromMeta(this.meta, session.debug.seed ?? randomSeed(), 'custom');
      session.run = this.state;
    }
    return this.state;
  }

  /** Recopie l'état du joueur (PV, objets) dans le RunState avant de quitter la salle. */
  persistPlayer(player: Player): void {
    const st = this.state;
    if (!st) return;
    st.hp = Math.max(1, Math.round(player.hp));
    st.revives = player.revives;
    this.syncWeapons(player);
  }

  // =========================================================================
  // Objets
  // =========================================================================

  lootContext(extra: Partial<LootContext> = {}): LootContext {
    const st = this.state!;
    const luck = st ? this.computeStats().luck : 0;
    return { luck, sector: st.sector, weaponPool: unlockedWeapons(this.meta), ...extra };
  }

  /** Flux RNG persistant de la run (état sauvegardé entre les salles). */
  rng(name: string): Rng {
    const st = this.state!;
    const saved = st.rngStates[name];
    return saved ? new Rng(saved) : deriveRng(st.seed, name);
  }

  saveRng(name: string, r: Rng): void {
    this.state!.rngStates[name] = r.getState();
  }

  rollLoot(kind: 'weapon' | 'armor' | 'any', minRarity?: Rarity): Item {
    const r = this.rng('loot');
    const ctx = this.lootContext({ minRarity });
    const k = kind === 'any' ? (r.chance(0.7) ? 'weapon' : 'armor') : kind;
    const item = k === 'weapon' ? rollWeapon(r, ctx) : rollArmor(r, ctx);
    this.saveRng('loot', r);
    return item;
  }

  /**
   * Équipe un objet : une arme va dans l'emplacement secondaire s'il est libre, sinon remplace l'arme
   * active ; une armure remplace l'armure. Renvoie l'objet remplacé (ou null).
   */
  equip(item: Item): Item | null {
    const st = this.state!;
    if (item.kind === 'armor') {
      const old = st.armor;
      st.armor = item;
      return old;
    }
    this.discover('weapons', item.defId);
    if (!st.secondary) {
      st.secondary = item;
      return null;
    }
    const old = st.primary;
    st.primary = item;
    return old;
  }

  /** Range un objet dans le sac ; renvoie false si le sac est plein. */
  stash(item: Item): boolean {
    const st = this.state!;
    if (st.backpack.length >= st.backpackSize) return false;
    st.backpack.push(item);
    return true;
  }

  /** Ramasse un objet au sol (touche F). */
  pickUp(room: RoomScene, g: GroundItem): void {
    const st = this.state;
    if (!st) return;
    room.loot.remove(g);
    this.syncWeapons(room.player);
    const old = this.equip(g.item);
    this.refreshPlayer(room.player);
    sfx.play('pickup');
    room.fx.floatText(room.player.x, room.player.y - 34, itemName(g.item).toUpperCase(), PALETTE.cyan, 13);
    if (old) {
      if (this.stash(old)) room.fx.floatText(room.player.x, room.player.y - 18, `${itemName(old)} → sac`, PALETTE.grey, 11);
      else room.loot.drop(old, room.player.x + 30, room.player.y + 10);
    }
  }

  /** Le joueur peut permuter ses armes : on recopie l'ordre courant dans l'état. */
  syncWeapons(player: Player): void {
    const st = this.state;
    if (!st) return;
    st.primary = player.weapons[0]?.item ?? null;
    st.secondary = player.weapons[1]?.item ?? null;
  }

  /** Tous les objets possédés, avec leur emplacement. */
  allItems(): { slot: 'primary' | 'secondary' | 'armor' | 'backpack'; item: Item }[] {
    const st = this.state!;
    const out: { slot: 'primary' | 'secondary' | 'armor' | 'backpack'; item: Item }[] = [];
    if (st.primary) out.push({ slot: 'primary', item: st.primary });
    if (st.secondary) out.push({ slot: 'secondary', item: st.secondary });
    if (st.armor) out.push({ slot: 'armor', item: st.armor });
    for (const item of st.backpack) out.push({ slot: 'backpack', item });
    return out;
  }

  /** Remplace un objet (amélioré, relancé) partout où il se trouve. */
  replaceItem(old: Item, nu: Item): void {
    const st = this.state!;
    if (st.primary === old) st.primary = nu as typeof st.primary;
    if (st.secondary === old) st.secondary = nu as typeof st.secondary;
    if (st.armor === old) st.armor = nu as typeof st.armor;
    st.backpack = st.backpack.map((i) => (i === old ? nu : i));
  }

  /** Équipe un objet du sac (l'objet remplacé prend sa place dans le sac). */
  equipFromBackpack(item: Item): void {
    const st = this.state!;
    st.backpack = st.backpack.filter((i) => i !== item);
    const old = this.equip(item);
    if (old) st.backpack.push(old);
  }

  /** Échange arme principale et secondaire. */
  swapWeapons(): void {
    const st = this.state!;
    [st.primary, st.secondary] = [st.secondary, st.primary];
    if (!st.primary) [st.primary, st.secondary] = [st.secondary, null];
  }

  /** Retire un objet de l'inventaire (vente, recyclage). Les armes équipées ne peuvent pas toutes partir. */
  removeItem(item: Item): boolean {
    const st = this.state!;
    if (st.primary === item) {
      if (!st.secondary) return false;
      st.primary = st.secondary;
      st.secondary = null;
      return true;
    }
    if (st.secondary === item) {
      st.secondary = null;
      return true;
    }
    if (st.armor === item) {
      st.armor = null;
      return true;
    }
    const n = st.backpack.length;
    st.backpack = st.backpack.filter((i) => i !== item);
    return st.backpack.length < n;
  }

  /** Recycle un objet du sac en Ferraille. */
  recycle(item: Item): number {
    const st = this.state!;
    if (!this.removeItem(item)) return 0;
    const v = scrapValue(item);
    st.scrap += v;
    return v;
  }

  // =========================================================================
  // Implants
  // =========================================================================

  implantPool(): string[] {
    return implantPool(unlockedPacks(this.meta));
  }

  onImplantAdded(id: string): void {
    this.discover('implants', id);
  }

  // =========================================================================
  // Crochets de la salle
  // =========================================================================

  hasSynergy(tag: string): boolean {
    return this.synergies.has(tag as ImplantTag);
  }

  healDropMult(): number {
    return 1;
  }

  healMult(): number {
    return this.alert.healMult * (1 + (this.state ? this.computeStatsCached().healingPct : 0));
  }

  creditMult(): number {
    return 1;
  }

  private statsCache: { at: number; stats: PlayerStats } | null = null;
  private computeStatsCached(): PlayerStats {
    const now = performance.now();
    if (!this.statsCache || now - this.statsCache.at > 500) this.statsCache = { at: now, stats: this.computeStats() };
    return this.statsCache.stats;
  }

  /** Mise à l'échelle des ennemis (secteur × niveau d'alerte). */
  enemyScaling(def: SectorDef): { hpMult: number; damageMult: number } {
    const a = this.alert;
    return { hpMult: def.hpMult * a.enemyHpMult, damageMult: def.damageMult * a.enemyDamageMult };
  }

  startBoss(scene: RoomScene, bossId: string): void {
    scene.startBossFight(bossId);
  }

  onRoomStart(scene: RoomScene): void {
    const st = this.ensureRun();
    this.synergies = registerImplantEffects(scene, st.implants);
    if (scene.data_.kind === 'calm' && this.currentType === 'chest') {
      // Coffre : deux objets (Rare minimum), on peut tout prendre
      const cx = scene.arena.width / 2;
      const cy = scene.arena.height / 2;
      scene.loot.drop(this.rollLoot('weapon', 'rare'), cx - 50, cy);
      scene.loot.drop(this.rollLoot('any', 'rare'), cx + 50, cy);
      for (let i = 0; i < 6; i++) scene.dropPickup(cx, cy, 'credit', 5);
      scene.fx.ring(cx, cy, 120, PALETTE.yellow, 600);
      scene.openExit();
    } else if (scene.data_.kind === 'calm' || scene.data_.kind === 'test') {
      if (scene.data_.kind === 'calm') scene.openExit();
    }
  }

  onRoomUpdate(_scene: RoomScene, _dt: number): void {}

  onEnemySpawned(_scene: RoomScene, e: Enemy): void {
    if (e.team === 'enemy' && !e.noReward) this.discover('enemies', e.def.id);
  }

  onEnemyKilled(_scene: RoomScene, e: Enemy, _hit: HitSpec | null): void {
    if (e.isElite && !e.noReward && e.team === 'enemy') {
      // Les élites lâchent toujours un objet Rare ou mieux
      _scene.loot.drop(this.rollLoot('any', 'rare'), e.x, e.y);
    }
  }

  /** Salle nettoyée : récompenses puis choix d'implant, puis ouverture de la sortie. */
  onRoomCleared(scene: RoomScene): void {
    const st = this.state;
    if (!st) {
      scene.openExit();
      return;
    }
    st.stats.roomsCleared++;
    const kind = scene.data_.kind;
    if (kind === 'test') {
      scene.openExit();
      return;
    }
    if (kind === 'boss') {
      st.stats.bossesKilled++;
      const bossId = this.sectorDef.bossId;
      if (!this.meta.codex.bosses.includes(bossId)) this.meta.codex.bosses.push(bossId);
      scene.loot.drop(this.rollLoot('weapon', 'epic'), scene.player.x + 60, scene.player.y);
    } else {
      const r = this.rng('rewards');
      if (r.chance(ROOM_ITEM_CHANCE)) scene.loot.drop(this.rollLoot('any'), scene.player.x + 50, scene.player.y + 10);
      this.saveRng('rewards', r);
    }
    scene.time.delayedCall(700, () => {
      if (scene.player.dead) return;
      scene.openImplantChoice(() => {
        this.refreshPlayer(scene.player);
        scene.openExit();
      });
    });
  }

  onRoomExit(scene: RoomScene): void {
    this.persistPlayer(scene.player);
    const kind = scene.data_.kind;
    if (kind === 'test') {
      const st = this.state!;
      scene.scene.restart({ kind: 'test', sector: Math.min(4, 1 + Math.floor(st.step / 3)), seed: `${st.seed}-${++st.step}` });
      return;
    }
    if (kind === 'boss') {
      this.completeSector(scene);
      return;
    }
    this.returnToMap(scene);
  }

  onPlayerDeath(scene: RoomScene, _cause: string): void {
    this.persistPlayer(scene.player);
    this.endRun(scene, false);
  }

  // =========================================================================
  // HUD
  // =========================================================================

  hudImplantsText(): string {
    const st = this.state;
    if (!st) return '';
    const syn = activeSynergies(st.implants);
    const parts = st.implants.map((i) => `${IMPLANTS_BY_ID[i.id]?.name ?? i.id}${i.level > 1 ? ` Mk${'I'.repeat(i.level)}` : ''}`);
    return parts.join(' · ') + (syn.length ? `\nSynergies : ${syn.length}` : '');
  }

  hudHint(room: RoomScene): string {
    if (room.loot.near) return '';
    return '';
  }

  minimapExtra(): ((g: Phaser.GameObjects.Graphics, x: number, y: number) => void) | null {
    return null;
  }
}
