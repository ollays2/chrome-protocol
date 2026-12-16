// Composants d'interface réutilisables : textes, panneaux, boutons néon, infobulles.
import Phaser from 'phaser';
import { FONT, PALETTE, css } from '../../theme';
import { sfx } from '../audio/Sfx';

export function label(scene: Phaser.Scene, x: number, y: number, text: string, size = 16, color: number = PALETTE.white, origin: [number, number] = [0, 0]): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color: css(color), stroke: '#05060d', strokeThickness: Math.max(2, size / 6), lineSpacing: 4 })
    .setOrigin(...origin);
}

export function title(scene: Phaser.Scene, x: number, y: number, text: string, size = 48, color: number = PALETTE.cyan): Phaser.GameObjects.Text {
  const t = label(scene, x, y, text, size, color, [0.5, 0.5]);
  t.setFontStyle('bold');
  t.setShadow(0, 0, css(color), 18, true, true);
  return t;
}

/** Panneau à coins lumineux. */
export function panel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number = PALETTE.cyan, alpha = 0.85): void {
  g.fillStyle(PALETTE.bgPanel, alpha);
  g.fillRect(x, y, w, h);
  g.lineStyle(1, color, 0.35);
  g.strokeRect(x, y, w, h);
  g.lineStyle(2, color, 1);
  const c = Math.min(18, w / 4, h / 4);
  g.lineBetween(x, y, x + c, y);
  g.lineBetween(x, y, x, y + c);
  g.lineBetween(x + w, y, x + w - c, y);
  g.lineBetween(x + w, y, x + w, y + c);
  g.lineBetween(x, y + h, x + c, y + h);
  g.lineBetween(x, y + h, x, y + h - c);
  g.lineBetween(x + w, y + h, x + w - c, y + h);
  g.lineBetween(x + w, y + h, x + w, y + h - c);
}

export interface ButtonOpts {
  width?: number;
  height?: number;
  color?: number;
  size?: number;
  disabled?: boolean;
  /** Infobulle affichée au survol. */
  onHover?: (over: boolean) => void;
}

export class NeonButton extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  private t: Phaser.GameObjects.Text;
  private over = false;
  disabled: boolean;
  w: number;
  h: number;
  color: number;
  selected = false;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, private onClick: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    this.w = opts.width ?? 260;
    this.h = opts.height ?? 44;
    this.color = opts.color ?? PALETTE.cyan;
    this.disabled = opts.disabled ?? false;
    this.g = scene.add.graphics();
    this.t = label(scene, 0, 0, text, opts.size ?? 17, this.color, [0.5, 0.5]);
    this.add([this.g, this.t]);
    this.setSize(this.w, this.h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerover', () => {
      this.over = true;
      if (!this.disabled) sfx.play('ui');
      opts.onHover?.(true);
      this.redraw();
    });
    this.on('pointerout', () => {
      this.over = false;
      opts.onHover?.(false);
      this.redraw();
    });
    this.on('pointerdown', () => {
      sfx.unlock();
      if (this.disabled) {
        sfx.play('deny');
        return;
      }
      sfx.play('uiConfirm');
      this.onClick();
    });
    this.redraw();
    scene.add.existing(this);
  }

  setText(text: string): this {
    this.t.setText(text);
    return this;
  }

  setDisabled(d: boolean): this {
    this.disabled = d;
    this.redraw();
    return this;
  }

  setSelected(s: boolean): this {
    this.selected = s;
    this.redraw();
    return this;
  }

  setColor(c: number): this {
    this.color = c;
    this.redraw();
    return this;
  }

  redraw(): void {
    const g = this.g;
    g.clear();
    const col = this.disabled ? PALETTE.grey : this.color;
    const hot = (this.over || this.selected) && !this.disabled;
    const x = -this.w / 2;
    const y = -this.h / 2;
    g.fillStyle(hot ? col : PALETTE.bgPanel, hot ? 0.22 : 0.85);
    g.fillRect(x, y, this.w, this.h);
    if (hot) {
      g.lineStyle(8, col, 0.15);
      g.strokeRect(x, y, this.w, this.h);
    }
    g.lineStyle(hot ? 2 : 1, col, hot ? 1 : 0.6);
    g.strokeRect(x, y, this.w, this.h);
    g.fillStyle(col, hot ? 1 : 0.6);
    g.fillRect(x, y, 4, this.h);
    this.t.setColor(css(this.disabled ? PALETTE.grey : hot ? PALETTE.white : col));
  }
}

export function button(scene: Phaser.Scene, x: number, y: number, text: string, onClick: () => void, opts: ButtonOpts = {}): NeonButton {
  return new NeonButton(scene, x, y, text, onClick, opts);
}

/** Effet glitch sur un texte (décalages et teintes aléatoires brefs). */
export function glitchText(scene: Phaser.Scene, t: Phaser.GameObjects.Text, intensity = 1): Phaser.Time.TimerEvent {
  const baseX = t.x;
  const baseColor = t.style.color;
  return scene.time.addEvent({
    delay: 90,
    loop: true,
    callback: () => {
      if (Math.random() < 0.12 * intensity) {
        t.x = baseX + Phaser.Math.Between(-6, 6) * intensity;
        t.setColor(Math.random() < 0.5 ? css(PALETTE.magenta) : css(PALETTE.cyan));
        t.setAlpha(0.7 + Math.random() * 0.3);
      } else {
        t.x = baseX;
        t.setColor(baseColor as string);
        t.setAlpha(1);
      }
    },
  });
}

/** Fond animé : grille en perspective et particules. */
export function animatedBackdrop(scene: Phaser.Scene, color: number = PALETTE.cyan, accent: number = PALETTE.magenta): Phaser.GameObjects.Graphics {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const g = scene.add.graphics().setDepth(-10);
  let t = 0;
  const handler = (_: number, dt: number) => {
    t += dt / 1000;
    g.clear();
    g.fillStyle(PALETTE.bg, 1);
    g.fillRect(0, 0, W, H);
    const horizon = H * 0.55;
    // Soleil/halo
    for (let i = 8; i >= 1; i--) {
      g.fillStyle(accent, 0.025);
      g.fillCircle(W / 2, horizon, 40 + i * 30);
    }
    // Lignes horizontales qui défilent
    for (let i = 0; i < 16; i++) {
      const k = ((i + (t * 0.6) % 1) / 16) ** 2;
      const y = horizon + k * (H - horizon);
      g.lineStyle(1, color, 0.05 + k * 0.35);
      g.lineBetween(0, y, W, y);
    }
    // Lignes de fuite
    for (let i = -12; i <= 12; i++) {
      g.lineStyle(1, color, 0.18);
      g.lineBetween(W / 2 + i * 12, horizon, W / 2 + i * 140, H);
    }
    // Silhouette de la Spire
    g.fillStyle(0x000000, 1);
    g.fillRect(W / 2 - 30, horizon - 260, 60, 260);
    g.fillRect(W / 2 - 60, horizon - 140, 120, 140);
    g.fillTriangle(W / 2 - 30, horizon - 260, W / 2 + 30, horizon - 260, W / 2, horizon - 330);
    g.lineStyle(2, accent, 0.8);
    g.strokeRect(W / 2 - 30, horizon - 260, 60, 120);
    g.lineStyle(1, color, 0.5);
    for (let k = 0; k < 10; k++) {
      if (Math.sin(t * 2 + k) > 0.3) g.lineBetween(W / 2 - 20, horizon - 250 + k * 24, W / 2 + 20, horizon - 250 + k * 24);
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, handler);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, handler));
  return g;
}
