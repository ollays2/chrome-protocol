// Carte du secteur : choix du prochain nœud (embranchements), résumé de la run.
import Phaser from 'phaser';
import { FONT, PALETTE, css } from '../theme';
import { animatedBackdrop, button, label, panel, title } from '../game/ui/ui';
import { RunController } from '../game/RunController';
import { availableNodes, NODE_LABELS, type MapNode, type NodeType } from '../core/map/sectorMap';
import { itemName } from '../core/loot/describe';
import { IMPLANTS_BY_ID } from '../data/implants';
import { mkLabel } from '../game/ui/implantCard';
import { SKILLS_BY_ID } from '../data/skills';
import { activeSynergies } from '../core/implants/implants';
import { SYNERGIES, TAG_COLORS } from '../data/implants';
import { sfx } from '../game/audio/Sfx';
import { RARITY_COLORS } from '../theme';

export const NODE_GLYPHS: Record<NodeType, string> = {
  combat: '✕',
  elite: '☠',
  shop: '₵',
  workshop: '⚙',
  event: '?',
  chest: '▣',
  boss: '◆',
};

export const NODE_COLORS: Record<NodeType, number> = {
  combat: PALETTE.cyan,
  elite: PALETTE.orange,
  shop: PALETTE.yellow,
  workshop: PALETTE.green,
  event: PALETTE.violet,
  chest: PALETTE.yellow,
  boss: PALETTE.magenta,
};

const NODE_HINTS: Record<NodeType, string> = {
  combat: 'Vagues d\'ennemis. Implant à la clé.',
  elite: 'Ennemis d\'élite : Noyaux et objet Rare+.',
  shop: 'Acheter, vendre, se soigner.',
  workshop: 'Améliorer, relancer, recycler.',
  event: 'Une rencontre… imprévisible.',
  chest: 'Deux objets Rare+ sans combat.',
  boss: 'Le gardien du secteur.',
};

export class MapScene extends Phaser.Scene {
  private choices: MapNode[] = [];
  private sel = 0;
  private gfx!: Phaser.GameObjects.Graphics;
  private hint!: Phaser.GameObjects.Text;
  private pos = new Map<string, { x: number; y: number }>();
  private t = 0;

  constructor() {
    super('Map');
  }

  create(): void {
    const run = RunController.get();
    const st = run.state;
    if (!st) {
      this.scene.start('Hub');
      return;
    }
    const W = this.scale.width;
    const H = this.scale.height;
    const sec = run.sectorDef;
    this.input.setDefaultCursor('default');
    this.cameras.main.fadeIn(250, 0, 0, 0);
    animatedBackdrop(this, sec.color, sec.accent);
    sfx.ambience(st.sector);
    title(this, 380, 46, `SECTEUR ${st.sector} · ${sec.name.toUpperCase()}`, 28, sec.color);
    label(this, 380, 80, sec.subtitle, 13, PALETTE.grey, [0.5, 0.5]);

    // Disposition des nœuds : rangée 0 en bas, boss en haut
    const map = run.map;
    const left = 70;
    const right = 690;
    const top = 130;
    const bottom = H - 70;
    for (const n of map.nodes) {
      const y = bottom - (n.row / (map.rows - 1)) * (bottom - top);
      this.pos.set(n.id, { x: left + n.x * (right - left), y });
    }
    this.gfx = this.add.graphics();
    this.choices = availableNodes(map, st.currentNode);
    this.sel = 0;

    // Nœuds (texte) — le reste est redessiné chaque frame
    for (const n of map.nodes) {
      const p = this.pos.get(n.id)!;
      const isChoice = this.choices.includes(n);
      const visited = map.visited.includes(n.id);
      const col = NODE_COLORS[n.type];
      const t = this.add
        .text(p.x, p.y, NODE_GLYPHS[n.type], { fontFamily: FONT, fontSize: n.type === 'boss' ? '30px' : '20px', color: css(visited ? PALETTE.grey : col) })
        .setOrigin(0.5)
        .setDepth(2);
      if (isChoice) {
        const zone = this.add.zone(p.x, p.y, 54, 54).setInteractive({ useHandCursor: true });
        zone.on('pointerover', () => {
          this.sel = this.choices.indexOf(n);
          sfx.play('ui');
        });
        zone.on('pointerdown', () => this.choose(n));
        t.setShadow(0, 0, css(col), 12, true, true);
      }
    }

    // Panneau latéral : état de la run
    const g = this.add.graphics();
    const px = 760;
    panel(g, px, 30, W - px - 30, H - 60, sec.color);
    let y = 50;
    const line = (s: string, size = 14, color: number = PALETTE.white) => {
      const t = label(this, px + 22, y, s, size, color);
      t.setWordWrapWidth(W - px - 74);
      y += t.height + 6;
      return t;
    };
    const stats = run.computeStats();
    line('ÉTAT DU RUNNER', 16, sec.color);
    line(`PV ${Math.round(st.hp)}/${Math.round(stats.maxHp)}   Bouclier ${Math.round(stats.maxShield)}   Armure ${Math.round(stats.armor)}`);
    line(`₵ ${st.credits}   ⚙ ${st.scrap}   ◆ ${st.cores} noyaux`, 14, PALETTE.yellow);
    if (st.revives > 0) line(`Sauvegarde de secours : ${st.revives}`, 13, PALETTE.green);
    if (st.alertLevel > 0) line(`Niveau d'alerte ${st.alertLevel}`, 13, PALETTE.danger);
    y += 6;
    line('ÉQUIPEMENT', 16, sec.color);
    for (const it of [st.primary, st.secondary, st.armor]) if (it) line(itemName(it), 13, RARITY_COLORS[it.rarity]);
    if (st.skill) line(`Compétence : ${SKILLS_BY_ID[st.skill].name}`, 13, PALETTE.white);
    if (st.backpack.length) line(`Sac : ${st.backpack.length}/${st.backpackSize}`, 12, PALETTE.grey);
    y += 6;
    line(`IMPLANTS ${st.implants.length}/${st.implantSlots}`, 16, sec.color);
    for (const i of st.implants) line(`${IMPLANTS_BY_ID[i.id].name}${mkLabel(i.level)}`, 13, TAG_COLORS[IMPLANTS_BY_ID[i.id].tags[0]]);
    for (const tag of activeSynergies(st.implants)) line(`◆ ${SYNERGIES[tag].name}`, 13, TAG_COLORS[tag]);

    this.hint = label(this, px + 22, H - 220, '', 14, PALETTE.white);
    this.hint.setWordWrapWidth(W - px - 74);
    button(this, px + (W - px - 30) / 2, H - 70, 'SAUVEGARDER ET QUITTER', () => {
      run.saveRun();
      this.scene.start('Menu');
    }, { width: 320, color: PALETTE.grey, size: 14 });

    const kb = this.input.keyboard!;
    kb.on('keydown', (ev: KeyboardEvent) => {
      if (['ArrowLeft', 'KeyA', 'KeyQ'].includes(ev.code)) this.sel = (this.sel + this.choices.length - 1) % this.choices.length;
      else if (['ArrowRight', 'KeyD'].includes(ev.code)) this.sel = (this.sel + 1) % this.choices.length;
      else if (['Enter', 'Space', 'KeyF'].includes(ev.code)) this.choose(this.choices[this.sel]);
      else return;
      sfx.play('ui');
    });
  }

  update(_t: number, dms: number): void {
    const run = RunController.get();
    if (!run.state || !this.gfx) return;
    this.t += dms / 1000;
    const map = run.map;
    const g = this.gfx;
    g.clear();
    // Liens
    for (const n of map.nodes) {
      const a = this.pos.get(n.id)!;
      for (const id of n.next) {
        const b = this.pos.get(id)!;
        const walked = map.visited.includes(n.id) && map.visited.includes(id);
        const open = n.id === run.state.currentNode;
        g.lineStyle(walked ? 3 : 2, walked ? PALETTE.cyan : open ? PALETTE.white : PALETTE.grid, walked ? 0.9 : open ? 0.6 : 0.9);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
    // Cercles des nœuds
    for (const n of map.nodes) {
      const p = this.pos.get(n.id)!;
      const col = NODE_COLORS[n.type];
      const visited = map.visited.includes(n.id);
      const isChoice = this.choices.includes(n);
      const r = n.type === 'boss' ? 28 : 19;
      g.fillStyle(PALETTE.bg, 1);
      g.fillCircle(p.x, p.y, r);
      if (visited) {
        g.fillStyle(PALETTE.cyan, 0.15);
        g.fillCircle(p.x, p.y, r);
        g.lineStyle(2, PALETTE.cyan, 0.6);
      } else g.lineStyle(isChoice ? 2 : 1, col, isChoice ? 1 : 0.4);
      g.strokeCircle(p.x, p.y, r);
      if (n.id === run.state.currentNode) {
        g.lineStyle(2, PALETTE.white, 0.9);
        g.strokeCircle(p.x, p.y, r + 6);
      }
      if (isChoice) {
        const pulse = 0.5 + 0.5 * Math.sin(this.t * 5);
        const selected = this.choices[this.sel] === n;
        g.lineStyle(selected ? 3 : 1, col, selected ? 0.5 + pulse * 0.5 : 0.3 + pulse * 0.3);
        g.strokeCircle(p.x, p.y, r + 6 + pulse * 4);
      }
    }
    const cur = this.choices[this.sel];
    this.hint?.setText(cur ? `▶ ${NODE_LABELS[cur.type].toUpperCase()}\n${NODE_HINTS[cur.type]}\n\n← → choisir · Entrée valider` : '');
  }

  private choose(n: MapNode | undefined): void {
    if (!n) return;
    sfx.unlock();
    sfx.play('door');
    this.input.keyboard?.removeAllListeners();
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.time.delayedCall(210, () => RunController.get().enterNode(this, n.id));
  }
}
