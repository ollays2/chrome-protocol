// Paramètres (audio, effets, clavier) et panneau de debug (?debug).
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { button, label, panel, title } from '../game/ui/ui';
import { saveSettings, settings } from '../game/settings';
import { sfx } from '../game/audio/Sfx';
import { session } from '../game/session';
import { RunController } from '../game/RunController';
import { MAP_ROWS } from '../core/map/sectorMap';

export class SettingsScene extends Phaser.Scene {
  private back = 'Menu';
  private layer!: Phaser.GameObjects.Container;

  constructor() {
    super('Settings');
  }

  init(data: { back?: string }): void {
    this.back = data.back ?? 'Menu';
  }

  create(): void {
    this.input.setDefaultCursor('default');
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => this.close());
  }

  private render(): void {
    this.layer?.destroy(true);
    this.layer = this.add.container(0, 0);
    const W = this.scale.width;
    const H = this.scale.height;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.layer.add(o);
      return o;
    };
    const g = add(this.add.graphics());
    g.fillStyle(0x000000, 0.9);
    g.fillRect(0, 0, W, H);
    panel(g, 140, 50, session.debug.enabled ? 640 : 1000, 610, PALETTE.cyan);
    add(title(this, session.debug.enabled ? 460 : W / 2, 90, 'PARAMÈTRES', 32));
    let y = 150;
    const cx = session.debug.enabled ? 460 : W / 2;
    const row = (name: string, value: string, onClick: () => void) => {
      add(label(this, cx - 260, y, name, 15, PALETTE.white, [0, 0.5]));
      add(button(this, cx + 150, y, value, () => {
        onClick();
        saveSettings();
        sfx.applyVolume();
        sfx.play('ui');
        this.render();
      }, { width: 220, height: 36, size: 14 }));
      y += 48;
    };
    const cycle = <T>(list: T[], cur: T): T => list[(list.indexOf(cur) + 1) % list.length];
    const pct = (v: number) => `${Math.round(v * 100)} %`;
    row('Volume général', pct(settings.masterVolume), () => (settings.masterVolume = cycle([0, 0.25, 0.5, 0.7, 1], settings.masterVolume)));
    row('Ambiance', pct(settings.musicVolume), () => (settings.musicVolume = cycle([0, 0.25, 0.5, 0.75, 1], settings.musicVolume)));
    row('Effets sonores', pct(settings.sfxVolume), () => (settings.sfxVolume = cycle([0, 0.4, 0.6, 0.8, 1], settings.sfxVolume)));
    row('Tremblement de l\'écran', pct(settings.screenShake), () => (settings.screenShake = cycle([0, 0.5, 1], settings.screenShake)));
    row('Effets réduits', settings.reducedEffects ? 'OUI' : 'NON', () => (settings.reducedEffects = !settings.reducedEffects));
    row('Pas de flash stroboscopique', settings.noStrobe ? 'OUI' : 'NON', () => (settings.noStrobe = !settings.noStrobe));
    row('Chiffres de dégâts', settings.showDamageNumbers ? 'OUI' : 'NON', () => (settings.showDamageNumbers = !settings.showDamageNumbers));
    row('Clavier', settings.keyboardLayout === 'auto' ? 'AUTO' : settings.keyboardLayout.toUpperCase(), () => (settings.keyboardLayout = cycle(['auto', 'azerty', 'qwerty'] as const, settings.keyboardLayout)));
    add(label(this, cx, y + 4, 'Les touches suivent la position physique : ZQSD (AZERTY) = WASD (QWERTY).\n« Effets réduits » est activé par défaut si votre système demande moins d\'animations.', 12, PALETTE.grey, [0.5, 0])).setAlign('center');

    if (session.debug.enabled) this.renderDebug(add);
    add(button(this, session.debug.enabled ? 460 : W / 2, H - 90, 'RETOUR', () => this.close(), { width: 240 }));
  }

  private renderDebug(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const g = add(this.add.graphics());
    panel(g, 800, 50, 440, 610, PALETTE.danger);
    add(title(this, 1020, 90, 'DEBUG', 28, PALETTE.danger));
    const d = session.debug;
    const run = RunController.get();
    let y = 150;
    const btn = (text: string, fn: () => void) => {
      add(button(this, 1020, y, text, () => {
        fn();
        this.render();
      }, { width: 360, height: 36, size: 13, color: PALETTE.danger }));
      y += 46;
    };
    btn(`Invincible : ${d.invincible ? 'OUI' : 'NON'}`, () => (d.invincible = !d.invincible));
    btn(`Un coup = un mort : ${d.oneShot ? 'OUI' : 'NON'}`, () => (d.oneShot = !d.oneShot));
    btn(`Hitboxes : ${d.showHitboxes ? 'OUI' : 'NON'} (prochaine salle)`, () => (d.showHitboxes = !d.showHitboxes));
    btn('+1000 Noyaux', () => {
      run.meta.cores += 1000;
      run.saveMeta();
    });
    btn(`Seed imposée : ${d.seed ?? 'aléatoire'}`, () => {
      const s = window.prompt('Seed (vide = aléatoire) :', d.seed ?? '');
      if (s !== null) d.seed = s.trim() || null;
    });
    if (run.state) {
      btn('+500 crédits, +200 ferraille', () => {
        run.state!.credits += 500;
        run.state!.scrap += 200;
      });
      for (let s = 1; s <= 4; s++) {
        btn(`Téléporter au boss du secteur ${s}`, () => this.teleportToBoss(s));
      }
    }
    add(label(this, 1020, 620, 'URL : ?debug&god&cores&hitbox&seed=XYZ&room=boss&sector=2', 11, PALETTE.grey, [0.5, 0.5]));
  }

  /** Place la run juste avant le boss d'un secteur et lance le combat. */
  private teleportToBoss(sector: number): void {
    const run = RunController.get();
    const st = run.state!;
    if (st.sector !== sector) {
      st.sector = sector;
      st.map = null;
      run.regenerateMap();
    }
    const last = run.map.nodes.find((n) => n.row === MAP_ROWS - 1)!;
    st.currentNode = last.id;
    for (const id of ['Room', 'Hud', 'Pause', 'Map', 'Implant']) if (this.scene.isActive(id) || this.scene.isPaused(id)) this.scene.stop(id);
    run.enterNode(this, run.map.nodes.find((n) => n.type === 'boss')!.id);
  }

  private close(): void {
    this.scene.stop();
    if (this.back === 'Pause') this.scene.resume('Pause');
    else this.scene.start(this.back);
  }
}
