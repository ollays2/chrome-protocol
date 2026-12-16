// Carte d'implant cliquable (choix après une salle, marchand, résumé de build).
import Phaser from 'phaser';
import { IMPLANTS_BY_ID, SYNERGIES, TAG_COLORS, TAG_LABELS } from '../../data/implants';
import type { ImplantInstance } from '../../core/run/runState';
import { countTags, SYNERGY_THRESHOLD } from '../../core/implants/implants';
import { FONT, PALETTE, css } from '../../theme';
import { sfx } from '../audio/Sfx';

export function mkLabel(level: number): string {
  return level <= 1 ? '' : ` Mk ${'I'.repeat(level)}`;
}

export interface ImplantCardOpts {
  width?: number;
  height?: number;
  /** Implants possédés (pour afficher l'avancement des synergies). */
  owned?: readonly ImplantInstance[];
  /** Niveau affiché (sinon déduit des implants possédés). */
  level?: number;
  footer?: string;
  onClick?: () => void;
  highlight?: number;
}

export class ImplantCard extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  private over = false;
  selected = false;
  readonly w: number;
  readonly h: number;
  private color: number;

  constructor(scene: Phaser.Scene, x: number, y: number, id: string, opts: ImplantCardOpts = {}) {
    super(scene, x, y);
    const def = IMPLANTS_BY_ID[id];
    this.w = opts.width ?? 260;
    this.h = opts.height ?? 230;
    this.color = opts.highlight ?? TAG_COLORS[def.tags[0]];
    this.g = scene.add.graphics();
    this.add(this.g);
    const owned = opts.owned ?? [];
    const existing = owned.find((o) => o.id === id);
    const level = opts.level ?? (existing ? existing.level + 1 : 1);
    const pad = 14;
    let cy = pad;
    const txt = (s: string, size: number, color: number, bold = false) => {
      const t = scene.add.text(pad, cy, s, { fontFamily: FONT, fontSize: `${size}px`, color: css(color), fontStyle: bold ? 'bold' : 'normal', wordWrap: { width: this.w - pad * 2 }, lineSpacing: 3 });
      this.add(t);
      cy += t.height + 6;
      return t;
    };
    if (existing && opts.level === undefined) txt(`AMÉLIORATION → Mk ${'I'.repeat(Math.min(3, level))}`, 11, PALETTE.yellow, true);
    txt(def.name + (opts.level !== undefined ? mkLabel(level) : ''), 16, PALETTE.white, true);
    // Tags
    let tx = pad;
    for (const tag of def.tags) {
      const t = scene.add.text(tx, cy, ` ${TAG_LABELS[tag]} `, { fontFamily: FONT, fontSize: '11px', color: css(PALETTE.bg), backgroundColor: css(TAG_COLORS[tag]) });
      this.add(t);
      tx += t.width + 6;
    }
    cy += 22;
    txt(def.description, 13, PALETTE.white);
    // Avancement des synergies si on prend cet implant
    if (opts.owned) {
      const counts = countTags(owned);
      for (const tag of def.tags) {
        const after = counts[tag] + (existing ? 0 : 1);
        const syn = SYNERGIES[tag];
        const active = after >= SYNERGY_THRESHOLD;
        txt(`${active ? '◆' : '◇'} ${syn.name} ${Math.min(after, SYNERGY_THRESHOLD)}/${SYNERGY_THRESHOLD}${active ? ' — ' + syn.description : ''}`, 11, active ? TAG_COLORS[tag] : PALETTE.grey);
      }
    }
    if (opts.footer) {
      const f = scene.add.text(this.w / 2, this.h - 12, opts.footer, { fontFamily: FONT, fontSize: '12px', color: css(PALETTE.cyan) }).setOrigin(0.5, 1);
      this.add(f);
    }
    this.setSize(this.w, this.h);
    if (opts.onClick) {
      // Zone de clic d'un conteneur : coordonnées décalées de la moitié de la taille (origine centrée)
      this.setInteractive(new Phaser.Geom.Rectangle(this.w / 2, this.h / 2, this.w, this.h), Phaser.Geom.Rectangle.Contains);
      this.input!.cursor = 'pointer';
      this.on('pointerover', () => {
        this.over = true;
        sfx.play('ui');
        this.redraw();
      });
      this.on('pointerout', () => {
        this.over = false;
        this.redraw();
      });
      this.on('pointerdown', () => {
        sfx.play('uiConfirm');
        opts.onClick!();
      });
    }
    this.redraw();
    scene.add.existing(this);
  }

  setSelected(s: boolean): this {
    this.selected = s;
    this.redraw();
    return this;
  }

  private redraw(): void {
    const g = this.g;
    const hot = this.over || this.selected;
    g.clear();
    g.fillStyle(hot ? this.color : PALETTE.bgPanel, hot ? 0.16 : 0.92);
    g.fillRect(0, 0, this.w, this.h);
    if (hot) {
      g.lineStyle(10, this.color, 0.15);
      g.strokeRect(0, 0, this.w, this.h);
    }
    g.lineStyle(hot ? 2 : 1, this.color, hot ? 1 : 0.6);
    g.strokeRect(0, 0, this.w, this.h);
    g.fillStyle(this.color, 1);
    g.fillRect(0, 0, this.w, 3);
  }
}
