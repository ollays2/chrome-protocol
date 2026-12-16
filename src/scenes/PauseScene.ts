// Pause (version initiale).
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { button, panel, title } from '../game/ui/ui';

export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  create(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.7);
    g.fillRect(0, 0, W, H);
    panel(g, W / 2 - 220, H / 2 - 160, 440, 320);
    title(this, W / 2, H / 2 - 110, 'PAUSE', 40);
    button(this, W / 2, H / 2, 'REPRENDRE', () => this.resume());
    button(this, W / 2, H / 2 + 60, 'MENU PRINCIPAL', () => {
      this.scene.stop('Room');
      this.scene.stop('Hud');
      this.scene.start('Menu');
    }, { color: PALETTE.magenta });
    this.input.keyboard?.on('keydown-ESC', () => this.resume());
  }

  private resume(): void {
    this.scene.stop();
    this.scene.resume('Room');
  }
}
