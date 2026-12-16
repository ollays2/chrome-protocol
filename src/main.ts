// Point d'entrée : configuration de Phaser et enregistrement des scènes.
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { RoomScene } from './scenes/RoomScene';
import { HudScene } from './scenes/HudScene';
import { MenuScene } from './scenes/MenuScene';
import { PauseScene } from './scenes/PauseScene';
import { HubScene } from './scenes/HubScene';
import { MapScene } from './scenes/MapScene';
import { EventScene } from './scenes/EventScene';
import { ShopScene } from './scenes/ShopScene';
import { WorkshopScene } from './scenes/WorkshopScene';
import { ImplantScene } from './scenes/ImplantScene';
import { EndScene } from './scenes/EndScene';
import { CodexScene } from './scenes/CodexScene';
import { SettingsScene } from './scenes/SettingsScene';
import { PALETTE } from './theme';
import { session } from './game/session';
import { RunController } from './game/RunController';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: PALETTE.bg,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false, fps: 60 } },
  render: { antialias: true, powerPreference: 'high-performance' },
  input: { gamepad: true },
  scene: [BootScene, MenuScene, HubScene, MapScene, RoomScene, HudScene, PauseScene, ImplantScene, EventScene, ShopScene, WorkshopScene, EndScene, CodexScene, SettingsScene],
});

// Accès console en mode debug
if (session.debug.enabled) Object.assign(window as object, { game, session, RunController });
