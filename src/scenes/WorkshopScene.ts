// Atelier : amélioration (+1 à +10, en Ferraille), relance d'affixes (en crédits), recyclage.
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { animatedBackdrop, button, label, title } from '../game/ui/ui';
import { RunController } from '../game/RunController';
import { canUpgrade, rerollCost, rerollItemAffix, scrapValue, upgradeCost, upgradeItem } from '../core/economy/economy';
import { MAX_UPGRADE_LEVEL, type Item } from '../core/loot/items';
import { formatAffix } from '../data/affixes';
import { affixDef } from '../core/loot/loot';
import type { AffixRoll } from '../core/loot/items';

function affixLabel(a: AffixRoll): string {
  const d = affixDef(a.id);
  return d ? formatAffix(d, a.value) : a.id;
}
import { ItemCard } from '../game/ui/ItemCard';
import { itemRow, rowList } from '../game/ui/inventory';
import { sfx } from '../game/audio/Sfx';

export class WorkshopScene extends Phaser.Scene {
  private layer!: Phaser.GameObjects.Container;
  private selected: Item | null = null;
  private msg = '« Atelier de Mme Okabe. On répare tout, sauf les sentiments. »';

  constructor() {
    super('Workshop');
  }

  create(): void {
    const run = RunController.get();
    this.input.setDefaultCursor('default');
    animatedBackdrop(this, PALETTE.green, run.sectorDef.accent);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    this.selected = run.state!.primary;
    this.render();
  }

  private render(): void {
    this.layer?.destroy(true);
    this.layer = this.add.container(0, 0);
    const run = RunController.get();
    const st = run.state!;
    const W = this.scale.width;
    const H = this.scale.height;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.layer.add(o);
      return o;
    };
    add(title(this, 330, 44, 'ATELIER', 32, PALETTE.green));
    add(label(this, 330, 80, this.msg, 13, PALETTE.grey, [0.5, 0.5]));
    add(label(this, W - 40, 30, `₵ ${st.credits}   ⚙ ${st.scrap}`, 16, PALETTE.yellow, [1, 0]));

    add(label(this, 40, 110, 'OBJETS', 14, PALETTE.green));
    const items = run.allItems();
    if (this.selected && !items.some((i) => i.item === this.selected)) this.selected = items[0]?.item ?? null;
    const rows = rowList(
      this,
      40,
      132,
      560,
      items.map(({ slot, item }) => itemRow(slot, item, { onClick: () => ((this.selected = item), this.render()) })),
      34,
      6,
    );
    rows.forEach((r, i) => {
      if (items[i].item === this.selected) r.setSelected(true);
      add(r);
    });

    const it = this.selected;
    if (it) {
      const card = add(new ItemCard(this, 660, 110, it, null, 'OBJET SÉLECTIONNÉ'));
      let y = 110 + card.height_ + 30;
      const x = 660 + 165;
      // Amélioration
      if (it.level < MAX_UPGRADE_LEVEL) {
        const cost = upgradeCost(it.level + 1);
        add(button(this, x, y, `AMÉLIORER → +${it.level + 1}  (${cost} ⚙)`, () => this.upgrade(it), { width: 330, color: PALETTE.green, disabled: !canUpgrade(it, st.scrap), size: 14 }));
      } else add(label(this, x, y, 'NIVEAU MAXIMUM', 14, PALETTE.yellow, [0.5, 0.5]));
      y += 52;
      // Relance des affixes
      const rc = rerollCost(it);
      it.affixes.forEach((a, i) => {
        add(button(this, x, y, `RELANCER « ${affixLabel(a).slice(0, 24)} » (${rc} ₵)`, () => this.reroll(it, i), { width: 330, height: 40, color: PALETTE.yellow, disabled: st.credits < rc, size: 12 }));
        y += 48;
      });
      // Recyclage
      const canRecycle = !(it === st.primary && !st.secondary);
      add(button(this, x, y + 6, `RECYCLER (+${scrapValue(it)} ⚙)`, () => this.recycle(it), { width: 330, color: PALETTE.orange, disabled: !canRecycle, size: 14 }));
    }

    add(button(this, 190, H - 50, 'QUITTER L\'ATELIER', () => run.returnToMap(this), { width: 300, color: PALETTE.cyan }));
  }

  private upgrade(it: Item): void {
    const run = RunController.get();
    const st = run.state!;
    if (!canUpgrade(it, st.scrap)) return;
    st.scrap -= upgradeCost(it.level + 1);
    const nu = upgradeItem(it);
    run.replaceItem(it, nu);
    this.selected = nu;
    sfx.play('levelup');
    this.msg = nu.level >= MAX_UPGRADE_LEVEL ? '« Parfait. Je ne peux rien faire de plus. Personne ne peut. »' : '« Et voilà. Ça tire plus fort, ou ça explose. On verra. »';
    this.render();
  }

  private reroll(it: Item, index: number): void {
    const run = RunController.get();
    const st = run.state!;
    const cost = rerollCost(it);
    if (st.credits < cost) return;
    st.credits -= cost;
    const r = run.rng('workshop');
    const nu = rerollItemAffix(it, index, r);
    run.saveRng('workshop', r);
    run.replaceItem(it, nu);
    this.selected = nu;
    sfx.play('glitch');
    this.msg = '« Nouvelle configuration. Remboursement impossible. »';
    this.render();
  }

  private recycle(it: Item): void {
    const run = RunController.get();
    const v = run.recycle(it);
    if (v <= 0) return;
    sfx.play('pickup', { pitch: 0.8 });
    this.msg = `« ${v} unités de ferraille. Ça lui fera des vacances. »`;
    this.selected = null;
    this.render();
  }
}
