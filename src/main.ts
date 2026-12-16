// Point d'entrée : configuration de Phaser et enregistrement des scènes.
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { RoomScene } from './scenes/RoomScene';
import { HudScene } from './scenes/HudScene';
import { MenuScene } from './scenes/MenuScene';
import { PauseScene } from './scenes/PauseScene';
import { PALETTE } from './theme';
import { session } from './game/session';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: PALETTE.bg,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false, fps: 60 } },
  render: { antialias: true, powerPreference: 'high-performance' },
  input: { gamepad: false },
  scene: [BootScene, MenuScene, RoomScene, HudScene, PauseScene],
});

// Accès console en mode debug
if (session.debug.enabled) (window as unknown as { game: Phaser.Game }).game = game;
