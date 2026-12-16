// Menu principal (version initiale).
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { animatedBackdrop, button, glitchText, label, title } from '../game/ui/ui';
import { sfx } from '../game/audio/Sfx';
import { randomSeed } from '../core/rng';
import { movementLabel } from '../game/input/InputManager';
import { settings } from '../game/settings';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    animatedBackdrop(this);
    const t = title(this, W / 2, 120, 'CHROME PROTOCOL', 64);
    glitchText(this, t, 1);
    label(this, W / 2, 175, 'NÉO-KYOTO · 2187', 16, PALETTE.magenta, [0.5, 0.5]);
    button(this, W / 2, H - 230, 'ENTRER DANS LA SPIRE', () => {
      sfx.unlock();
      this.scene.start('Room', { kind: 'test', sector: 1, seed: randomSeed() });
    }, { width: 340, height: 52, size: 20 });
    label(this, W / 2, H - 40, `${movementLabel(settings.keyboardLayout)} déplacement · Souris viser/tirer · Clic droit arme secondaire · Espace dash · E compétence · F interagir · Échap pause`, 12, PALETTE.grey, [0.5, 0.5]);
    this.input.keyboard?.once('keydown', () => sfx.unlock());
  }
}
