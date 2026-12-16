// Menu principal.
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { animatedBackdrop, button, glitchText, label, title } from '../game/ui/ui';
import { sfx } from '../game/audio/Sfx';
import { movementLabel } from '../game/input/InputManager';
import { settings } from '../game/settings';
import { RunController } from '../game/RunController';
import { session } from '../game/session';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const run = RunController.get();
    this.input.setDefaultCursor('default');
    animatedBackdrop(this);
    const t = title(this, W / 2, 140, 'CHROME PROTOCOL', 68);
    glitchText(this, t, 1);
    label(this, W / 2, 200, 'NÉO-KYOTO · 2187 · LA SPIRE D\'HELIX CORP', 16, PALETTE.magenta, [0.5, 0.5]);
    let y = H / 2 + 20;
    if (run.hasSavedRun) {
      button(this, W / 2, y, 'CONTINUER LA RUN', () => {
        sfx.unlock();
        this.scene.start('Map');
      }, { width: 360, height: 52, size: 20, color: PALETTE.magenta });
      y += 66;
    }
    button(this, W / 2, y, 'CLINIQUE', () => {
      sfx.unlock();
      this.scene.start('Hub');
    }, { width: 360, height: 52, size: 20 });
    y += 66;
    button(this, W / 2, y, 'PARAMÈTRES', () => this.scene.start('Settings', { back: 'Menu' }), { width: 360, height: 44, size: 16, color: PALETTE.grey });
    if (session.debug.enabled) label(this, 20, 20, 'MODE DEBUG', 14, PALETTE.danger);
    label(this, W / 2, H - 40, `${movementLabel(settings.keyboardLayout)} déplacement · Souris viser/tirer · Clic droit arme secondaire · Espace dash · E compétence · F interagir · Échap pause`, 12, PALETTE.grey, [0.5, 0.5]);
    this.input.keyboard?.once('keydown', () => sfx.unlock());
  }
}
