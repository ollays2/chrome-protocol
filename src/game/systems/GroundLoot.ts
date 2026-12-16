// Objets au sol : affichage (couleur de rareté, glitch pour les Prototypes), proximité, ramassage.
import Phaser from 'phaser';
import type { Item } from '../../core/loot/items';
import { itemName } from '../../core/loot/describe';
import { RARITY_COLORS, FONT, css } from '../../theme';

export interface GroundItem {
  item: Item;
  x: number;
  y: number;
  icon: Phaser.GameObjects.Image;
  beam: Phaser.GameObjects.Image;
  text: Phaser.GameObjects.Text;
  age: number;
}

export class GroundLoot {
  items: GroundItem[] = [];
  /** Objet le plus proche du joueur (à portée d'interaction). */
  near: GroundItem | null = null;

  constructor(private scene: Phaser.Scene) {}

  drop(item: Item, x: number, y: number): GroundItem {
    const col = RARITY_COLORS[item.rarity];
    const tex = item.kind === 'weapon' ? 'loot_weapon' : 'loot_armor';
    const beam = this.scene.add.image(x, y - 30, 'glow').setTint(col).setBlendMode(Phaser.BlendModes.ADD).setScale(0.35, 1.2).setAlpha(0.35).setDepth(4);
    const icon = this.scene.add.image(x, y, tex).setTint(col).setBlendMode(Phaser.BlendModes.ADD).setDepth(5);
    const text = this.scene.add
      .text(x, y - 34, itemName(item), { fontFamily: FONT, fontSize: '12px', color: css(col), stroke: '#05060d', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(30)
      .setAlpha(0.85);
    const g: GroundItem = { item, x, y, icon, beam, text, age: 0 };
    this.items.push(g);
    // Petit bond à l'apparition
    icon.setScale(0.2);
    this.scene.tweens.add({ targets: icon, scale: 1, duration: 300, ease: 'Back.easeOut' });
    return g;
  }

  update(dt: number, px: number, py: number): void {
    this.near = null;
    let best = 60;
    for (const g of this.items) {
      g.age += dt;
      g.icon.y = g.y + Math.sin(g.age * 3) * 3;
      g.icon.rotation += dt * 0.8;
      g.beam.setAlpha(0.25 + Math.sin(g.age * 4) * 0.1);
      if (g.item.rarity === 'prototype') {
        // Effet glitch
        const glitch = Math.random() < 0.08;
        g.icon.x = g.x + (glitch ? Phaser.Math.Between(-5, 5) : 0);
        g.text.x = g.x + (glitch ? Phaser.Math.Between(-4, 4) : 0);
        g.icon.setTint(glitch ? 0xff2bd6 : RARITY_COLORS.prototype);
      }
      const d = Phaser.Math.Distance.Between(px, py, g.x, g.y);
      if (d < best) {
        best = d;
        this.near = g;
      }
      g.text.setAlpha(d < 160 ? 1 : 0.55);
    }
  }

  remove(g: GroundItem): void {
    g.icon.destroy();
    g.beam.destroy();
    g.text.destroy();
    this.items = this.items.filter((i) => i !== g);
    if (this.near === g) this.near = null;
  }

  clear(): void {
    for (const g of [...this.items]) this.remove(g);
  }
}
