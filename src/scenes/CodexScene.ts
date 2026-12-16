// Codex : ennemis, boss, armes, implants et synergies découverts.
import Phaser from 'phaser';
import { DAMAGE_COLORS, DAMAGE_LABELS, PALETTE } from '../theme';
import { animatedBackdrop, button, label, panel, title } from '../game/ui/ui';
import { RunController } from '../game/RunController';
import { ENEMIES } from '../data/enemies';
import { BOSSES } from '../data/bosses';
import { WEAPONS } from '../data/weapons';
import { IMPLANTS, SYNERGIES, TAG_COLORS, TAG_LABELS, IMPLANT_TAGS } from '../data/implants';
import { rowList, type ListRow } from '../game/ui/inventory';
import { DAMAGE_TYPES, type Resistances } from '../core/types';
import { formatTime } from './EndScene';

type Tab = 'enemies' | 'bosses' | 'weapons' | 'implants' | 'synergies' | 'stats';
const TABS: { id: Tab; label: string }[] = [
  { id: 'enemies', label: 'ENNEMIS' },
  { id: 'bosses', label: 'BOSS' },
  { id: 'weapons', label: 'ARMES' },
  { id: 'implants', label: 'IMPLANTS' },
  { id: 'synergies', label: 'SYNERGIES' },
  { id: 'stats', label: 'STATISTIQUES' },
];

function resistText(r: Resistances): string {
  const parts: string[] = [];
  for (const t of DAMAGE_TYPES) {
    const v = r[t];
    if (!v) continue;
    parts.push(`${DAMAGE_LABELS[t]} ${v > 0 ? 'résiste' : 'faible'} ${Math.round(Math.abs(v) * 100)} %`);
  }
  return parts.join(' · ') || 'Aucune résistance particulière';
}

export class CodexScene extends Phaser.Scene {
  private tab: Tab = 'enemies';
  private layer!: Phaser.GameObjects.Container;
  private detail!: Phaser.GameObjects.Text;

  constructor() {
    super('Codex');
  }

  create(): void {
    this.input.setDefaultCursor('default');
    animatedBackdrop(this, PALETTE.violet, PALETTE.cyan);
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Hub'));
  }

  private render(): void {
    this.layer?.destroy(true);
    this.layer = this.add.container(0, 0);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.layer.add(o);
      return o;
    };
    const W = this.scale.width;
    const H = this.scale.height;
    add(title(this, W / 2, 38, 'CODEX', 32, PALETTE.violet));
    TABS.forEach((t, i) => {
      const b = add(button(this, 130 + i * 205, 90, t.label, () => ((this.tab = t.id), this.render()), { width: 195, height: 34, size: 13, color: PALETTE.violet }));
      b.setSelected(t.id === this.tab);
    });
    const g = add(this.add.graphics());
    panel(g, 30, 120, 600, 540, PALETTE.violet, 0.8);
    panel(g, 650, 120, 600, 540, PALETTE.cyan, 0.8);
    this.detail = add(label(this, 672, 140, 'Survolez une entrée.', 14, PALETTE.white));
    this.detail.setWordWrapWidth(556);
    const meta = RunController.get().meta;
    const codex = meta.codex;
    const unknown = (n: number): ListRow => ({ tag: '???', text: '— non découvert —', color: PALETTE.grey, right: `#${n}` });
    let rows: ListRow[] = [];
    switch (this.tab) {
      case 'enemies':
        rows = ENEMIES.map((e, i) => {
          if (!(e.id in codex.enemies)) return unknown(i + 1);
          return {
            tag: `SECTEUR ${e.minSector}+`, text: e.name, color: e.color, right: `${codex.enemies[e.id]} tués`, rightColor: PALETTE.grey,
            onHover: () => this.detail.setText(`${e.name.toUpperCase()}\n\n${e.description}\n\nPV ${e.hp} · Armure ${e.armor} · Vitesse ${e.speed}\n\n${resistText(e.resistances)}`),
          };
        });
        break;
      case 'bosses':
        rows = BOSSES.map((b, i) => {
          if (!codex.bosses.includes(b.id)) return unknown(i + 1);
          return {
            tag: `SECTEUR ${b.sector}`, text: `${b.name} — ${b.title}`, color: b.color,
            onHover: () => this.detail.setText(`${b.name.toUpperCase()}\n${b.title}\n\n${b.description}\n\n${b.intro}\n\n${resistText(b.resistances)}\nPhases : ${b.phaseThresholds.length + 1}`),
          };
        });
        break;
      case 'weapons':
        rows = WEAPONS.map((w, i) => {
          if (!codex.weapons.includes(w.id)) return unknown(i + 1);
          return {
            tag: DAMAGE_LABELS[w.type].toUpperCase(), text: w.name, color: DAMAGE_COLORS[w.type],
            onHover: () => this.detail.setText(`${w.name.toUpperCase()}\n\n${w.description}\n\nType : ${DAMAGE_LABELS[w.type]}\nDégâts ${w.damage} · Cadence ${w.fireRate}/s · Chargeur ${w.magazine || '∞'}`),
          };
        });
        break;
      case 'implants':
        rows = IMPLANTS.map((im, i) => {
          if (!codex.implants.includes(im.id)) return unknown(i + 1);
          return {
            tag: TAG_LABELS[im.tags[0]].toUpperCase(), text: im.name, color: TAG_COLORS[im.tags[0]],
            onHover: () => this.detail.setText(`${im.name.toUpperCase()}\n\n${im.description}\n\nTags : ${im.tags.map((t) => TAG_LABELS[t]).join(', ')}${im.pack ? `\nPaquet : ${im.pack}` : ''}`),
          };
        });
        break;
      case 'synergies':
        rows = IMPLANT_TAGS.map((t) => ({
          tag: TAG_LABELS[t].toUpperCase(), text: SYNERGIES[t].name, color: TAG_COLORS[t],
          onHover: () => this.detail.setText(`${SYNERGIES[t].name.toUpperCase()}\n\nActivée avec 3 implants « ${TAG_LABELS[t]} ».\n\n${SYNERGIES[t].description}`),
        }));
        break;
      case 'stats': {
        const s = meta.stats;
        this.detail.setText(
          [
            `Runs : ${s.runs}`,
            `Victoires : ${s.victories}`,
            `Morts : ${s.deaths}`,
            `Meilleur secteur : ${Math.min(4, s.bestSector)}${s.victories ? ' (sommet atteint)' : ''}`,
            `Meilleur temps : ${s.bestTime !== null ? formatTime(s.bestTime) : '—'}`,
            `Ennemis éliminés : ${s.totalKills}`,
            `Dégâts infligés : ${Math.round(s.totalDamage).toLocaleString('fr-FR')}`,
            `Noyaux gagnés : ${s.totalCoresEarned}`,
            `Temps de jeu : ${formatTime(s.playTime)}`,
            `Niveau d'alerte max : ${meta.maxAlertLevel}`,
          ].join('\n\n'),
        );
        break;
      }
    }
    const rowH = Math.min(34, Math.floor(520 / Math.max(1, rows.length)) - 4);
    for (const r of rowList(this, 46, 136, 568, rows, rowH, 4)) add(r);
    add(button(this, W / 2, H - 30, 'RETOUR', () => this.scene.start('Hub'), { width: 220, height: 36, size: 14 }));
  }
}
