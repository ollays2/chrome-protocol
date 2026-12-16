// Carte d'objet : nom (couleur de rareté, glitch pour Prototype), affixes, comparaison vert/rouge.
import Phaser from 'phaser';
import type { Item } from '../../core/loot/items';
import { compareItems, itemLines, itemName } from '../../core/loot/describe';
import { WEAPONS_BY_ID } from '../../data/weapons';
import { ARMORS_BY_ID } from '../../data/armors';
import { DAMAGE_COLORS, DAMAGE_LABELS, FONT, PALETTE, RARITY_COLORS, css } from '../../theme';

export const CARD_WIDTH = 330;

export class ItemCard extends Phaser.GameObjects.Container {
  private glitchTimer?: Phaser.Time.TimerEvent;
  height_ = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, item: Item, compareTo: Item | null, header?: string, footer?: string) {
    super(scene, x, y);
    const col = RARITY_COLORS[item.rarity];
    const W = CARD_WIDTH;
    const g = scene.add.graphics();
    this.add(g);
    let cy = 12;
    const add = (text: string, size: number, color: number, bold = false, wrap = W - 24) => {
      const t = scene.add.text(12, cy, text, { fontFamily: FONT, fontSize: `${size}px`, color: css(color), fontStyle: bold ? 'bold' : 'normal', wordWrap: { width: wrap }, lineSpacing: 2 });
      this.add(t);
      cy += t.height + 4;
      return t;
    };
    if (header) add(header, 11, PALETTE.grey);
    const name = add(itemName(item), 16, col, true);
    const sub = item.kind === 'weapon'
      ? `${DAMAGE_LABELS[WEAPONS_BY_ID[item.defId].type]} · ${WEAPONS_BY_ID[item.defId].description}`
      : `Armure ${item.armor} · ${ARMORS_BY_ID[item.defId]?.description ?? ''}`;
    const subT = add(sub, 11, item.kind === 'weapon' ? DAMAGE_COLORS[WEAPONS_BY_ID[item.defId].type] : PALETTE.grey);
    subT.setAlpha(0.9);
    for (const line of itemLines(item)) add(line, 12, line.startsWith('★') ? PALETTE.yellow : PALETTE.white);
    cy += 4;
    // Comparaison
    const rows = compareItems(item, compareTo);
    if (compareTo) add(`Comparé à : ${itemName(compareTo)}`, 11, PALETTE.grey);
    for (const r of rows) {
      const color = r.delta > 0 ? PALETTE.green : r.delta < 0 ? PALETTE.danger : PALETTE.white;
      const arrow = r.delta > 0 ? '▲' : r.delta < 0 ? '▼' : ' ';
      const t1 = scene.add.text(12, cy, r.label, { fontFamily: FONT, fontSize: '12px', color: css(PALETTE.grey) });
      const t2 = scene.add.text(W - 12, cy, `${r.value} ${arrow}`, { fontFamily: FONT, fontSize: '12px', color: css(color) }).setOrigin(1, 0);
      this.add([t1, t2]);
      if (r.other !== null && r.delta !== 0) {
        const t3 = scene.add.text(W - 92, cy, `(${r.other})`, { fontFamily: FONT, fontSize: '11px', color: css(PALETTE.grey) }).setOrigin(1, 0);
        this.add(t3);
      }
      cy += 17;
    }
    if (footer) {
      cy += 4;
      add(footer, 12, PALETTE.cyan);
    }
    cy += 8;
    this.height_ = cy;
    g.fillStyle(PALETTE.bgPanel, 0.95);
    g.fillRect(0, 0, W, cy);
    g.lineStyle(6, col, 0.12);
    g.strokeRect(0, 0, W, cy);
    g.lineStyle(2, col, 0.9);
    g.strokeRect(0, 0, W, cy);
    g.fillStyle(col, 1);
    g.fillRect(0, 0, W, 3);
    if (item.rarity === 'prototype') {
      this.glitchTimer = scene.time.addEvent({
        delay: 80,
        loop: true,
        callback: () => {
          const on = Math.random() < 0.15;
          name.x = 12 + (on ? Phaser.Math.Between(-4, 4) : 0);
          name.setColor(css(on ? PALETTE.magenta : col));
        },
      });
    }
    scene.add.existing(this);
    this.setDepth(1000);
  }

  /** Place la carte en restant dans l'écran. */
  placeNear(x: number, y: number): this {
    const W = this.scene.scale.width;
    const H = this.scene.scale.height;
    this.setPosition(Math.min(W - CARD_WIDTH - 8, Math.max(8, x)), Math.min(H - this.height_ - 8, Math.max(8, y)));
    return this;
  }

  destroy(fromScene?: boolean): void {
    this.glitchTimer?.remove();
    super.destroy(fromScene);
  }
}
