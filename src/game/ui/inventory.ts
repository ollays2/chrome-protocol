// Liste d'inventaire réutilisable (marchand, atelier, pause).
import Phaser from 'phaser';
import type { Item } from '../../core/loot/items';
import { itemName } from '../../core/loot/describe';
import { FONT, PALETTE, RARITY_COLORS, css } from '../../theme';
import { sfx } from '../audio/Sfx';

export const SLOT_LABELS: Record<string, string> = {
  primary: 'PRINCIPALE',
  secondary: 'SECONDAIRE',
  armor: 'ARMURE',
  backpack: 'SAC',
};

export interface ListRow {
  /** Petit libellé à gauche (emplacement, catégorie). */
  tag: string;
  text: string;
  color: number;
  /** Texte aligné à droite (prix…). */
  right?: string;
  rightColor?: number;
  disabled?: boolean;
  onClick?: () => void;
  onHover?: () => void;
}

/** Rangée cliquable. */
export class RowButton extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  private over = false;
  selected = false;

  constructor(scene: Phaser.Scene, x: number, y: number, private rw: number, private rh: number, private row: ListRow) {
    super(scene, x, y);
    this.g = scene.add.graphics();
    const w = rw;
    const h = rh;
    const tag = scene.add.text(10, h / 2, row.tag, { fontFamily: FONT, fontSize: '10px', color: css(PALETTE.grey) }).setOrigin(0, 0.5);
    const t = scene.add.text(100, h / 2, row.text, { fontFamily: FONT, fontSize: '14px', color: css(row.disabled ? PALETTE.grey : row.color) }).setOrigin(0, 0.5);
    this.add([this.g, tag, t]);
    if (row.right) this.add(scene.add.text(w - 10, h / 2, row.right, { fontFamily: FONT, fontSize: '13px', color: css(row.rightColor ?? PALETTE.yellow) }).setOrigin(1, 0.5));
    this.setSize(w, h);
    // Zone de clic d'un conteneur : coordonnées décalées de la moitié de la taille (origine centrée)
    this.setInteractive(new Phaser.Geom.Rectangle(w / 2, h / 2, w, h), Phaser.Geom.Rectangle.Contains);
    this.input!.cursor = 'pointer';
    this.on('pointerover', () => {
      this.over = true;
      sfx.play('ui');
      row.onHover?.();
      this.redraw();
    });
    this.on('pointerout', () => {
      this.over = false;
      this.redraw();
    });
    this.on('pointerdown', () => {
      if (row.disabled) {
        sfx.play('deny');
        return;
      }
      sfx.play('uiConfirm');
      row.onClick?.();
    });
    this.redraw();
    scene.add.existing(this);
  }

  setSelected(v: boolean): this {
    this.selected = v;
    this.redraw();
    return this;
  }

  private redraw(): void {
    const g = this.g;
    g.clear();
    const hot = this.over || this.selected;
    g.fillStyle(hot ? this.row.color : PALETTE.bgPanel, hot ? 0.14 : 0.8);
    g.fillRect(0, 0, this.rw, this.rh);
    g.lineStyle(1, this.row.color, hot ? 0.9 : 0.25);
    g.strokeRect(0, 0, this.rw, this.rh);
    g.fillStyle(this.row.color, hot ? 1 : 0.5);
    g.fillRect(0, 0, 3, this.rh);
  }
}

/** Construit une liste verticale de rangées ; renvoie le conteneur. */
export function rowList(scene: Phaser.Scene, x: number, y: number, w: number, rows: ListRow[], rowH = 34, gap = 6): RowButton[] {
  return rows.map((r, i) => new RowButton(scene, x, y + i * (rowH + gap), w, rowH, r));
}

export function itemRow(slot: string, item: Item, extra: Partial<ListRow> = {}): ListRow {
  return { tag: SLOT_LABELS[slot] ?? slot, text: itemName(item), color: RARITY_COLORS[item.rarity], ...extra };
}
