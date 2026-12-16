// Événements narratifs : choix, jet de chance, conséquences.
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { animatedBackdrop, button, label, panel, title } from '../game/ui/ui';
import { RunController } from '../game/RunController';
import { EVENTS, type EventChoice, type EventDef, type EventOutcome } from '../data/events';
import { Rng } from '../core/rng';
import { ItemCard } from '../game/ui/ItemCard';
import type { Item } from '../core/loot/items';
import { scrapValue } from '../core/economy/economy';
import { sfx } from '../game/audio/Sfx';

/** Choisit l'événement d'un nœud (déterministe selon la seed du nœud). */
export function pickEvent(seed: string, sector: number): EventDef {
  const pool = EVENTS.filter((e) => !e.sectors || e.sectors.includes(sector));
  return new Rng(seed + '|event').pick(pool);
}

/** Applique un résultat d'événement à l'état de la run (hors objet, implant et combat). */
export function applyOutcome(run: RunController, o: EventOutcome): void {
  const st = run.state!;
  if (o.credits) st.credits = Math.max(0, st.credits + o.credits);
  if (o.scrap) st.scrap += o.scrap;
  if (o.cores) st.cores += o.cores;
  if (o.maxHp) {
    st.bonusMaxHp = (st.bonusMaxHp ?? 0) + o.maxHp;
    st.hp += o.maxHp;
  }
  if (o.hpPct) {
    const max = run.computeStats().maxHp;
    const heal = o.hpPct > 0 ? run.alert.healMult : 1;
    st.hp = Math.max(1, Math.min(max, Math.round(st.hp + max * o.hpPct * heal)));
  }
}

export class EventScene extends Phaser.Scene {
  private seed = '';
  private layer!: Phaser.GameObjects.Container;
  private ev!: EventDef;

  constructor() {
    super('Event');
  }

  init(data: { seed: string }): void {
    this.seed = data.seed;
  }

  create(): void {
    const run = RunController.get();
    this.input.setDefaultCursor('default');
    animatedBackdrop(this, PALETTE.violet, run.sectorDef.accent);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    this.ev = pickEvent(this.seed, run.state!.sector);
    this.showIntro();
  }

  private frame(heading: string, text: string): number {
    this.layer?.destroy(true);
    this.layer = this.add.container(0, 0);
    const W = this.scale.width;
    const g = this.add.graphics();
    panel(g, W / 2 - 420, 70, 840, 560, PALETTE.violet);
    this.layer.add(g);
    this.layer.add(title(this, W / 2, 120, heading.toUpperCase(), 30, PALETTE.violet));
    const t = label(this, W / 2, 170, text, 17, PALETTE.white, [0.5, 0]);
    t.setWordWrapWidth(740).setAlign('center');
    this.layer.add(t);
    const st = RunController.get().state!;
    this.layer.add(label(this, W / 2, 600, `₵ ${st.credits}   ⚙ ${st.scrap}   PV ${Math.round(st.hp)}`, 13, PALETTE.grey, [0.5, 0.5]));
    return 170 + t.height + 40;
  }

  private showIntro(): void {
    const st = RunController.get().state!;
    let y = this.frame(this.ev.title, this.ev.text);
    for (const c of this.ev.choices) {
      const cost = c.costCredits ?? 0;
      const extra = c.chance !== undefined ? `  (${Math.round(c.chance * 100)} %)` : '';
      const b = button(this, this.scale.width / 2, y, c.label + extra, () => this.resolve(c), { width: 560, color: PALETTE.cyan, disabled: cost > st.credits, size: 15 });
      this.layer.add(b);
      y += 58;
    }
  }

  private resolve(c: EventChoice): void {
    const run = RunController.get();
    const r = new Rng(this.seed + '|roll');
    const ok = c.chance === undefined || r.chance(c.chance);
    const o = ok ? c.success : c.fail ?? c.success;
    sfx.play(ok ? 'uiConfirm' : 'hurt');
    applyOutcome(run, o);
    const y = this.frame(this.ev.title, o.text);
    if (o.item) {
      const item = run.rollLoot(o.item.kind ?? 'any', o.item.rarity);
      this.offerItem(item, y);
      return;
    }
    const next = () => {
      if (o.implant) {
        this.scene.launch('Implant', { onDone: () => run.returnToMap(this), heading: 'IMPLANT OFFERT', noSkipReward: true });
        this.scene.bringToTop('Implant');
      } else if (o.fight) {
        this.scene.start('Room', run.roomData(o.fight, this.seed + '|ambush', 0.6));
      } else run.returnToMap(this);
    };
    const labelNext = o.fight ? 'SE BATTRE' : o.implant ? 'CHOISIR UN IMPLANT' : 'CONTINUER';
    this.layer.add(button(this, this.scale.width / 2, Math.max(y, 400), labelNext, next, { width: 320, color: o.fight ? PALETTE.danger : PALETTE.cyan }));
  }

  /** Objet obtenu : l'équiper (l'ancien part dans le sac) ou le recycler. */
  private offerItem(item: Item, y: number): void {
    const run = RunController.get();
    const st = run.state!;
    const W = this.scale.width;
    const current = item.kind === 'armor' ? st.armor : st.secondary ? st.primary : null;
    const card = new ItemCard(this, W / 2 - 165, y - 10, item, current);
    this.layer.add(card);
    const by = Math.min(560, y + card.height_ + 10);
    this.layer.add(button(this, W / 2 - 150, by, 'ÉQUIPER', () => {
      const old = run.equip(item);
      if (old && !run.stash(old)) st.scrap += scrapValue(old);
      run.returnToMap(this);
    }, { width: 260 }));
    this.layer.add(button(this, W / 2 + 150, by, `RECYCLER (+${scrapValue(item)} ⚙)`, () => {
      st.scrap += scrapValue(item);
      run.returnToMap(this);
    }, { width: 260, color: PALETTE.orange }));
  }
}
