// Démarrage : génération des textures, chargement des paramètres.
import Phaser from 'phaser';
import { generateTextures } from '../game/render/textures';
import { loadSettings } from '../game/settings';
import { detectKeyboardLayout } from '../game/input/InputManager';
import { session } from '../game/session';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    loadSettings();
    void detectKeyboardLayout();
    generateTextures(this);
    const params = new URLSearchParams(location.search);
    if (session.debug.enabled && params.has('room')) {
      this.scene.start('Room', { kind: (params.get('room') || 'test') as never, sector: Number(params.get('sector') ?? 1), seed: session.debug.seed ?? 'TEST' });
    } else {
      this.scene.start('Menu');
    }
  }
}
