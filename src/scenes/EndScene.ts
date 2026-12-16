// Écran de fin de run : victoire ou mort, statistiques, Noyaux gagnés.
import Phaser from 'phaser';
import { PALETTE } from '../theme';
import { animatedBackdrop, button, glitchText, label, panel, title } from '../game/ui/ui';
import type { RunSummary } from '../core/meta/meta';
import type { RunStats } from '../core/run/runStats';
import type { RunState } from '../core/run/runState';
import { itemName } from '../core/loot/describe';
import { IMPLANTS_BY_ID } from '../data/implants';
import { mkLabel } from '../game/ui/implantCard';
import { getProtocol } from '../core/run/runSetup';
import { RARITY_COLORS } from '../theme';
import { sfx } from '../game/audio/Sfx';

const DEATH_QUIPS = [
  'Transfert de conscience en cours… Votre nouveau corps sent le neuf. Et le formol.',
  'HELIX a enregistré votre échec. Il l\'a trouvé « instructif ».',
  'Le Dr Vasquez soupire. Encore un corps à rembourser.',
  'Mort cérébrale confirmée. Sauvegarde restaurée. Dignité : non restaurée.',
  'Votre assurance santé a résilié votre contrat. Posthumément.',
];

const VICTORY_QUIPS = [
  'HELIX s\'éteint. Quelque part, un serveur de secours s\'allume.',
  'La Spire s\'effondre en silence. Le loyer, lui, ne baisse pas.',
];

export function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export class EndScene extends Phaser.Scene {
  constructor() {
    super('End');
  }

  create(data: { summary: RunSummary; stats: RunStats; build: RunState }): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const { summary: s, stats, build } = data;
    const win = s.victory;
    const color = win ? PALETTE.cyan : PALETTE.danger;
    this.input.setDefaultCursor('default');
    animatedBackdrop(this, color, PALETTE.magenta);
    this.cameras.main.fadeIn(400, 0, 0, 0);
    sfx.play(win ? 'levelup' : 'glitch');

    const t = title(this, W / 2, 70, win ? 'HELIX NEUTRALISÉ' : 'SIGNAL PERDU', 48, color);
    if (!win) glitchText(this, t, 1.2);
    const quips = win ? VICTORY_QUIPS : DEATH_QUIPS;
    const q = quips[Math.abs(Math.floor(stats.time * 7 + stats.kills)) % quips.length];
    label(this, W / 2, 120, q, 15, PALETTE.grey, [0.5, 0.5]);

    const g = this.add.graphics();
    panel(g, 80, 160, 540, 420, color);
    panel(g, 660, 160, 540, 420, PALETTE.magenta);
    let y = 182;
    const row = (k: string, v: string, c: number = PALETTE.white) => {
      label(this, 104, y, k, 14, PALETTE.grey);
      label(this, 596, y, v, 15, c, [1, 0]);
      y += 30;
    };
    row('Protocole', getProtocol(s.protocol).name);
    row('Secteur atteint', win ? 'Sommet de la Spire' : `${s.sector} / 4`);
    if (!win) row('Cause de la mort', s.cause ?? '?', PALETTE.danger);
    row('Durée', formatTime(s.time));
    row('Ennemis éliminés', `${s.kills}  (élites ${stats.elitesKilled}, boss ${stats.bossesKilled})`);
    row('Salles nettoyées', `${stats.roomsCleared}`);
    row('Dégâts infligés', Math.round(s.damage).toLocaleString('fr-FR'));
    row('Dégâts subis', Math.round(stats.damageTaken).toLocaleString('fr-FR'));
    row('Arme la plus utilisée', s.bestWeapon ?? '—');
    if (s.alertLevel > 0) row('Niveau d\'alerte', `${s.alertLevel}`, PALETTE.danger);
    row('Seed', s.seed, PALETTE.grey);
    y += 8;
    label(this, W / 4 + 30, y + 10, `+${s.cores} NOYAUX`, 30, PALETTE.magenta, [0.5, 0]).setShadow(0, 0, '#ff2bd6', 16, true, true);
    if (win) label(this, W / 4 + 30, y + 52, 'Bonus de victoire ×1,5 inclus', 12, PALETTE.grey, [0.5, 0]);

    // Build final
    let by = 182;
    const bl = (s2: string, c: number = PALETTE.white, size = 14) => {
      const tt = label(this, 684, by, s2, size, c);
      by += tt.height + 6;
    };
    bl('BUILD FINAL', PALETTE.magenta, 16);
    for (const it of [build.primary, build.secondary, build.armor]) if (it) bl(itemName(it), RARITY_COLORS[it.rarity]);
    by += 6;
    for (const i of build.implants) bl(`${IMPLANTS_BY_ID[i.id]?.name ?? i.id}${mkLabel(i.level)}`, PALETTE.cyan, 13);
    by += 6;
    bl(`Crédits non dépensés : ${build.credits}`, PALETTE.grey, 12);

    button(this, W / 2, H - 70, 'RETOUR À LA CLINIQUE', () => this.scene.start('Hub'), { width: 340, height: 50, size: 18, color: color });
    this.input.keyboard?.once('keydown-ENTER', () => this.scene.start('Hub'));
  }
}
