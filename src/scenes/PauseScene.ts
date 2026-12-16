// Pause : résumé complet du build (statistiques, équipement, implants, synergies) et inventaire.
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { button, label, panel, title } from '../game/ui/ui';
import { RunController } from '../game/RunController';
import type { RoomScene } from './RoomScene';
import { ItemCard } from '../game/ui/ItemCard';
import { itemRow, rowList } from '../game/ui/inventory';
import { IMPLANTS_BY_ID, SYNERGIES, TAG_COLORS, TAG_LABELS } from '../data/implants';
import { activeSynergies, countTags, SYNERGY_THRESHOLD } from '../core/implants/implants';
import { mkLabel } from '../game/ui/implantCard';
import { SKILLS_BY_ID } from '../data/skills';
import { DAMAGE_LABELS } from '../theme';
import { DAMAGE_TYPES } from '../core/types';
import type { Item } from '../core/loot/items';
import { scrapValue } from '../core/economy/economy';
import { sfx } from '../game/audio/Sfx';

export class PauseScene extends Phaser.Scene {
  private layer!: Phaser.GameObjects.Container;
  private preview: ItemCard | null = null;
  private selected: Item | null = null;

  constructor() {
    super('Pause');
  }

  create(): void {
    this.input.setDefaultCursor('default');
    this.selected = null;
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-TAB', () => this.resume());
  }

  private get room(): RoomScene {
    return this.scene.get('Room') as RoomScene;
  }

  private render(): void {
    this.layer?.destroy(true);
    this.preview?.destroy();
    this.preview = null;
    this.layer = this.add.container(0, 0);
    const run = RunController.get();
    const st = run.state;
    const W = this.scale.width;
    const H = this.scale.height;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.layer.add(o);
      return o;
    };
    const g = add(this.add.graphics());
    g.fillStyle(0x000000, 0.82);
    g.fillRect(0, 0, W, H);
    add(title(this, W / 2, 34, 'PAUSE', 30));

    // --- Statistiques
    panel(g, 20, 64, 300, 590, PALETTE.cyan);
    const p = this.room.player;
    const s = p.stats;
    let y = 80;
    const stat = (k: string, v: string, c: number = PALETTE.white) => {
      add(label(this, 36, y, k, 12, PALETTE.grey));
      add(label(this, 304, y, v, 13, c, [1, 0]));
      y += 21;
    };
    const pct = (v: number) => `${Math.round(v * 100)} %`;
    add(label(this, 36, y, 'STATISTIQUES', 14, PALETTE.cyan));
    y += 26;
    stat('PV', `${Math.ceil(p.hp)} / ${Math.round(s.maxHp)}`, PALETTE.hp);
    stat('Bouclier', `${Math.round(s.maxShield)} (régén. ${s.shieldRegenDelay.toFixed(1)} s)`, PALETTE.shield);
    stat('Armure', `${Math.round(s.armor)}`);
    stat('Dégâts', `+${pct(s.damagePct)}`);
    stat('Cadence', `+${pct(s.fireRatePct)}`);
    stat('Critique', `${pct(s.critChance)} · ×${s.critDamage.toFixed(2)}`, PALETTE.yellow);
    stat('Vitesse', `${Math.round(s.speed)}`);
    stat('Énergie', `${Math.round(s.maxEnergy)} (+${s.energyRegen.toFixed(1)}/s)`, PALETTE.energy);
    stat('Chance', `${Math.round(s.luck)}`);
    stat('Dash', `${s.dashCharges} charge(s) · ${s.dashCooldown.toFixed(2)} s`);
    if (s.statusChance) stat('Chance de statut', `+${pct(s.statusChance)}`);
    if (s.lifeSteal) stat('Vol de vie', pct(s.lifeSteal));
    if (s.skillCooldownPct) stat('Recharge compétence', `−${pct(s.skillCooldownPct)}`);
    for (const t of DAMAGE_TYPES) if (s.typeDamagePct[t]) stat(`Dégâts ${DAMAGE_LABELS[t]}`, `+${pct(s.typeDamagePct[t])}`);
    if (st?.skill) {
      y += 6;
      stat('Compétence', SKILLS_BY_ID[st.skill].name, PALETTE.yellow);
    }

    if (st) {
      // --- Équipement et sac
      panel(g, 336, 64, 400, 590, PALETTE.magenta);
      add(label(this, 352, 80, 'ÉQUIPEMENT ET SAC (clic : sélectionner)', 14, PALETTE.magenta));
      run.syncWeapons(p);
      const items = run.allItems();
      const rows = rowList(this, 352, 108, 368, items.map(({ slot, item }) => itemRow(slot, item, {
        onHover: () => this.showPreview(item),
        onClick: () => ((this.selected = item), this.render()),
      })), 32, 5);
      rows.forEach((r, i) => {
        if (items[i].item === this.selected) r.setSelected(true);
        add(r);
      });
      let by = 108 + items.length * 37 + 16;
      add(label(this, 352, by, `Sac : ${st.backpack.length}/${st.backpackSize}`, 12, PALETTE.grey));
      by += 30;
      const sel = this.selected;
      if (sel) {
        if (st.backpack.includes(sel)) {
          add(button(this, 536, by, 'ÉQUIPER', () => {
            run.equipFromBackpack(sel);
            run.refreshPlayer(p);
            sfx.play('pickup');
            this.selected = null;
            this.render();
          }, { width: 360, size: 14 }));
          by += 50;
          add(button(this, 536, by, `JETER AU SOL`, () => {
            run.removeItem(sel);
            this.room.loot.drop(sel, p.x + 30, p.y);
            this.selected = null;
            this.render();
          }, { width: 360, size: 14, color: PALETTE.orange }));
          by += 50;
        } else if (sel.kind === 'weapon' && st.secondary) {
          add(button(this, 536, by, 'ÉCHANGER PRINCIPALE / SECONDAIRE', () => {
            run.swapWeapons();
            run.refreshPlayer(p);
            this.render();
          }, { width: 360, size: 13 }));
          by += 50;
        }
        add(label(this, 536, by, `Valeur de recyclage : ${scrapValue(sel)} ⚙ (à l'atelier)`, 11, PALETTE.grey, [0.5, 0]));
      }

      // --- Implants et synergies
      panel(g, 752, 64, 508, 590, PALETTE.green);
      let iy = 80;
      add(label(this, 768, iy, `IMPLANTS ${st.implants.length}/${st.implantSlots}`, 14, PALETTE.green));
      iy += 26;
      for (const inst of st.implants) {
        const d = IMPLANTS_BY_ID[inst.id];
        add(label(this, 768, iy, `${d.name}${mkLabel(inst.level)}`, 13, TAG_COLORS[d.tags[0]]));
        add(label(this, 1244, iy, d.tags.map((t) => TAG_LABELS[t]).join(' · '), 11, PALETTE.grey, [1, 0]));
        iy += 18;
        const desc = add(label(this, 780, iy, d.description, 11, PALETTE.white));
        desc.setWordWrapWidth(460);
        iy += desc.height + 8;
      }
      iy += 6;
      add(label(this, 768, iy, 'SYNERGIES (3 implants du même tag)', 14, PALETTE.green));
      iy += 24;
      const counts = countTags(st.implants);
      const active = new Set(activeSynergies(st.implants));
      for (const [tag, n] of Object.entries(counts) as [keyof typeof counts, number][]) {
        if (n === 0) continue;
        const on = active.has(tag);
        const syn = SYNERGIES[tag];
        const t = add(label(this, 768, iy, `${on ? '◆' : '◇'} ${syn.name} (${TAG_LABELS[tag]} ${Math.min(n, SYNERGY_THRESHOLD)}/${SYNERGY_THRESHOLD})${on ? ' — ' + syn.description : ''}`, 12, on ? TAG_COLORS[tag] : PALETTE.grey));
        t.setWordWrapWidth(480);
        iy += t.height + 6;
      }
      add(label(this, 768, 610, `₵ ${st.credits}   ⚙ ${st.scrap}   ◆ ${st.cores}   ·   Seed ${st.seed}`, 12, PALETTE.yellow));
    }

    add(button(this, W / 2 - 280, H - 34, 'REPRENDRE', () => this.resume(), { width: 240, height: 40, size: 15 }));
    add(button(this, W / 2, H - 34, 'PARAMÈTRES', () => {
      this.scene.launch('Settings', { back: 'Pause' });
      this.scene.pause();
    }, { width: 240, height: 40, size: 15, color: PALETTE.grey }));
    add(button(this, W / 2 + 280, H - 34, 'QUITTER (sauvegarde)', () => this.quit(), { width: 240, height: 40, size: 14, color: PALETTE.magenta }));
    this.events.off(Phaser.Scenes.Events.RESUME);
    this.events.on(Phaser.Scenes.Events.RESUME, () => this.render());
  }

  private showPreview(item: Item): void {
    this.preview?.destroy();
    const st = RunController.get().state!;
    const cmp = item.kind === 'armor' ? (st.armor === item ? null : st.armor) : item === st.primary ? st.secondary : st.primary;
    this.preview = new ItemCard(this, 0, 0, item, cmp, 'APERÇU').setDepth(10);
    this.preview.placeNear(752, 70);
  }

  private resume(): void {
    this.scene.stop();
    this.scene.resume('Room');
  }

  /** Quitter : la run reprendra à la dernière sauvegarde (avant cette salle). */
  private quit(): void {
    const run = RunController.get();
    run.reloadFromSave();
    this.scene.stop('Room');
    this.scene.stop('Hud');
    this.scene.stop();
    this.scene.start('Menu');
  }
}
