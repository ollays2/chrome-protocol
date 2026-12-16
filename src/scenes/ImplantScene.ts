// Choix d'implant : 1 parmi 3, relances, remplacement quand les emplacements sont pleins.
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { button, label, panel, title } from '../game/ui/ui';
import { ImplantCard, mkLabel } from '../game/ui/implantCard';
import { RunController } from '../game/RunController';
import { addImplant, replaceImplant, rollImplantChoices } from '../core/implants/implants';
import { IMPLANTS_BY_ID } from '../data/implants';
import { sfx } from '../game/audio/Sfx';

export interface ImplantSceneData {
  onDone: () => void;
  /** Scène à reprendre à la fermeture (si elle a été mise en pause). */
  from?: string;
  /** Titre alternatif (marchand, événement). */
  heading?: string;
  /** Pas d'option « ignorer » rémunérée. */
  noSkipReward?: boolean;
}

/** Crédits obtenus en ignorant le choix d'implant. */
export const SKIP_CREDITS = 20;
/** Ferraille obtenue en recyclant un implant remplacé. */
export const IMPLANT_RECYCLE_SCRAP = 15;

export class ImplantScene extends Phaser.Scene {
  private data_!: ImplantSceneData;
  private choices: string[] = [];
  private layer!: Phaser.GameObjects.Container;
  private done = false;
  private replacing = false;

  constructor() {
    super('Implant');
  }

  init(data: ImplantSceneData): void {
    this.data_ = data;
    this.done = false;
  }

  create(): void {
    const run = RunController.get();
    const st = run.state!;
    const r = run.rng('implants');
    this.choices = rollImplantChoices(r, run.implantPool(), st.implants, 3);
    run.saveRng('implants', r);
    this.input.setDefaultCursor('default');
    this.render();
    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => {
      const keys: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };
      const i = keys[ev.code];
      if (i !== undefined && this.choices[i] && this.layer.length > 0 && !this.replacing) this.pick(this.choices[i]);
    });
  }

  private clear(): void {
    this.layer?.destroy(true);
    this.layer = this.add.container(0, 0);
  }

  private render(): void {
    this.replacing = false;
    this.clear();
    const run = RunController.get();
    const st = run.state!;
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.75);
    g.fillRect(0, 0, W, H);
    this.layer.add(g);
    this.layer.add(title(this, W / 2, 90, this.data_.heading ?? 'IMPLANT DISPONIBLE', 34, PALETTE.green));
    this.layer.add(label(this, W / 2, 130, `Emplacements : ${st.implants.length}/${st.implantSlots}   ·   1, 2, 3 pour choisir`, 14, PALETTE.grey, [0.5, 0.5]));
    const cw = 280;
    const gap = 30;
    const x0 = W / 2 - (cw * 3 + gap * 2) / 2;
    this.choices.forEach((id, i) => {
      const card = new ImplantCard(this, x0 + i * (cw + gap), 170, id, { width: cw, height: 270, owned: st.implants, footer: `[${i + 1}]`, onClick: () => this.pick(id) });
      this.layer.add(card);
    });
    const by = 500;
    if (st.implantRerolls > 0) {
      this.layer.add(button(this, W / 2 - 170, by, `RELANCER (${st.implantRerolls})`, () => this.reroll(), { width: 280, color: PALETTE.yellow }));
    }
    const skipLabel = this.data_.noSkipReward ? 'IGNORER' : `IGNORER (+${SKIP_CREDITS} ₵)`;
    this.layer.add(button(this, W / 2 + (st.implantRerolls > 0 ? 170 : 0), by, skipLabel, () => this.skip(), { width: 280, color: PALETTE.grey }));
    this.layer.add(this.ownedStrip(by + 60));
  }

  private ownedStrip(y: number): Phaser.GameObjects.Text {
    const st = RunController.get().state!;
    const names = st.implants.map((i) => IMPLANTS_BY_ID[i.id].name + mkLabel(i.level)).join('  ·  ') || 'aucun';
    return label(this, this.scale.width / 2, y, `Implants : ${names}`, 13, PALETTE.cyan, [0.5, 0]);
  }

  private reroll(): void {
    const run = RunController.get();
    const st = run.state!;
    if (st.implantRerolls <= 0) return;
    st.implantRerolls--;
    const r = run.rng('implants');
    this.choices = rollImplantChoices(r, run.implantPool(), st.implants, 3);
    run.saveRng('implants', r);
    sfx.play('glitch');
    this.render();
  }

  private skip(): void {
    const st = RunController.get().state!;
    if (!this.data_.noSkipReward) st.credits += SKIP_CREDITS;
    this.close();
  }

  private pick(id: string): void {
    if (this.done) return;
    const run = RunController.get();
    const st = run.state!;
    const res = addImplant(st.implants, st.implantSlots, id);
    if (res === 'full') {
      this.askReplace(id);
      return;
    }
    run.onImplantAdded(id);
    sfx.play('levelup');
    this.close();
  }

  /** Tous les emplacements sont pris : choisir l'implant à remplacer (il est recyclé). */
  private askReplace(id: string): void {
    this.clear();
    this.replacing = true;
    const st = RunController.get().state!;
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.8);
    g.fillRect(0, 0, W, H);
    panel(g, 60, 60, W - 120, H - 120, PALETTE.orange);
    this.layer.add(g);
    this.layer.add(title(this, W / 2, 100, 'EMPLACEMENTS PLEINS', 30, PALETTE.orange));
    this.layer.add(label(this, W / 2, 140, `Choisissez l'implant à remplacer par « ${IMPLANTS_BY_ID[id].name} » (recyclé : +${IMPLANT_RECYCLE_SCRAP} ferraille)`, 14, PALETTE.white, [0.5, 0.5]));
    const n = st.implants.length;
    const cw = Math.min(220, (W - 200) / n - 16);
    const x0 = W / 2 - (n * (cw + 16) - 16) / 2;
    st.implants.forEach((inst, i) => {
      const card = new ImplantCard(this, x0 + i * (cw + 16), 180, inst.id, {
        width: cw,
        height: 230,
        level: inst.level,
        highlight: PALETTE.orange,
        onClick: () => {
          const run = RunController.get();
          replaceImplant(st.implants, i, id);
          st.scrap += IMPLANT_RECYCLE_SCRAP;
          run.onImplantAdded(id);
          sfx.play('levelup');
          this.close();
        },
      });
      this.layer.add(card);
    });
    this.layer.add(button(this, W / 2, H - 120, 'ANNULER', () => this.render(), { color: PALETTE.grey }));
  }

  private close(): void {
    if (this.done) return;
    this.done = true;
    const from = this.data_.from;
    const cb = this.data_.onDone;
    this.scene.stop();
    if (from) this.scene.resume(from);
    cb();
  }
}
