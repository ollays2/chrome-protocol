// Marchand : achat d'objets, soins, implant, ferraille ; vente du sac.
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { animatedBackdrop, button, label, title } from '../game/ui/ui';
import { RunController } from '../game/RunController';
import { generateShopStock, sellPrice, scrapValue, type ShopEntry } from '../core/economy/economy';
import { deriveRng } from '../core/rng';
import { ItemCard } from '../game/ui/ItemCard';
import { itemRow, rowList, type ListRow } from '../game/ui/inventory';
import type { Item } from '../core/loot/items';
import { sfx } from '../game/audio/Sfx';

const GREETINGS = [
  '« Bienvenue chez Kenji. Tout est garanti, sauf ce qui ne l\'est pas. »',
  '« Paiement en crédits, en organes ou en secrets d\'entreprise. »',
  '« Ce fusil ? Un seul propriétaire. Il ne s\'en sert plus. »',
  '« Vous montez dans la Spire ? Achetez deux de tout. »',
];

export class ShopScene extends Phaser.Scene {
  private layer!: Phaser.GameObjects.Container;
  private preview: ItemCard | null = null;
  private msg = '';

  constructor() {
    super('Shop');
  }

  create(): void {
    const run = RunController.get();
    const st = run.state!;
    this.input.setDefaultCursor('default');
    animatedBackdrop(this, PALETTE.yellow, run.sectorDef.accent);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    if (!st.shop) {
      st.shop = generateShopStock(deriveRng(st.seed, 'shop', st.sector, st.currentNode ?? ''), run.lootContext(), run.alert.priceMult);
      run.saveRun();
    }
    this.msg = GREETINGS[st.step % GREETINGS.length];
    this.events.on(Phaser.Scenes.Events.RESUME, () => this.render());
    this.render();
  }

  private get stock(): ShopEntry[] {
    return RunController.get().state!.shop as ShopEntry[];
  }

  private render(): void {
    this.layer?.destroy(true);
    this.preview?.destroy();
    this.preview = null;
    this.layer = this.add.container(0, 0);
    const run = RunController.get();
    const st = run.state!;
    const W = this.scale.width;
    const H = this.scale.height;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.layer.add(o);
      return o;
    };
    add(title(this, 330, 44, 'MARCHAND', 32, PALETTE.yellow));
    add(label(this, 330, 80, this.msg, 13, PALETTE.grey, [0.5, 0.5]));
    const maxHp = run.computeStats().maxHp;
    add(label(this, W - 40, 30, `₵ ${st.credits}   ⚙ ${st.scrap}   PV ${Math.round(st.hp)}/${Math.round(maxHp)}`, 16, PALETTE.yellow, [1, 0]));

    const rows: ListRow[] = this.stock.map((e) => this.entryRow(e));
    add(label(this, 40, 110, 'EN VENTE', 14, PALETTE.yellow));
    for (const b of rowList(this, 40, 132, 580, rows, 36, 6)) add(b);

    const invY = 132 + rows.length * 42 + 30;
    add(label(this, 40, invY - 22, 'VOTRE INVENTAIRE (clic : vendre)', 14, PALETTE.cyan));
    const inv = run.allItems().map(({ slot, item }) => {
      const price = sellPrice(item, st.sector);
      const canSell = !(slot === 'primary' && !st.secondary);
      return itemRow(slot, item, {
        right: canSell ? `+${price} ₵` : '—',
        rightColor: PALETTE.green,
        disabled: !canSell,
        onHover: () => this.showPreview(item, this.currentFor(item)),
        onClick: () => {
          if (!run.removeItem(item)) return;
          st.credits += price;
          sfx.play('credits');
          this.msg = '« Je vous en donne ça. C\'est du vol, mais c\'est vous qui êtes volé. »';
          this.render();
        },
      });
    });
    for (const b of rowList(this, 40, invY, 580, inv, 32, 4)) add(b);

    add(button(this, W - 190, H - 50, 'QUITTER LA BOUTIQUE', () => run.returnToMap(this), { width: 300, color: PALETTE.cyan }));
  }

  /** Objet équipé auquel comparer. */
  private currentFor(item: Item): Item | null {
    const st = RunController.get().state!;
    if (item.kind === 'armor') return st.armor === item ? null : st.armor;
    if (item === st.primary) return null;
    return st.secondary ? st.primary : null;
  }

  private showPreview(item: Item, compare: Item | null): void {
    this.preview?.destroy();
    this.preview = new ItemCard(this, 660, 110, item, compare, compare ? 'APERÇU' : 'APERÇU (aucune comparaison)');
  }

  private entryRow(e: ShopEntry): ListRow {
    const run = RunController.get();
    const st = run.state!;
    const afford = st.credits >= e.price && !e.sold;
    const right = e.sold ? 'VENDU' : `${e.price} ₵`;
    const rightColor = e.sold ? PALETTE.grey : afford ? PALETTE.yellow : PALETTE.danger;
    const buy = (fn: () => void) => () => {
      if (!afford) return;
      st.credits -= e.price;
      e.sold = true;
      sfx.play('credits');
      fn();
      run.saveRun();
      this.render();
    };
    switch (e.kind) {
      case 'item':
        return itemRow(e.item.kind === 'armor' ? 'armor' : 'ARME', e.item, {
          right,
          rightColor,
          disabled: !afford,
          onHover: () => this.showPreview(e.item, this.currentFor(e.item)),
          onClick: buy(() => {
            const old = run.equip(e.item);
            if (old && !run.stash(old)) {
              st.scrap += scrapValue(old);
              this.msg = 'Sac plein : l\'ancien objet a été recyclé.';
            } else this.msg = old ? 'Équipé. L\'ancien objet est dans votre sac.' : 'Équipé.';
          }),
        });
      case 'heal':
        return {
          tag: 'SOINS', text: `Nano-réparation (+${Math.round(e.amountPct * 100)} % PV)`, color: PALETTE.green, right, rightColor, disabled: !afford,
          onClick: buy(() => {
            const max = run.computeStats().maxHp;
            st.hp = Math.min(max, Math.round(st.hp + max * e.amountPct * run.alert.healMult));
            sfx.play('heal');
          }),
        };
      case 'implant':
        return {
          tag: 'IMPLANT', text: 'Implant au choix (1 parmi 3)', color: PALETTE.magenta, right, rightColor, disabled: !afford,
          onClick: buy(() => {
            this.scene.pause();
            this.scene.launch('Implant', { onDone: () => undefined, from: 'Shop', heading: 'IMPLANT ACHETÉ', noSkipReward: true });
          }),
        };
      case 'scrap':
        return {
          tag: 'FERRAILLE', text: `Lot de ferraille (+${e.amount} ⚙)`, color: PALETTE.orange, right, rightColor, disabled: !afford,
          onClick: buy(() => {
            st.scrap += e.amount;
          }),
        };
    }
  }
}
