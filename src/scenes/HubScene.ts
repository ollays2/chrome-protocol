// La Clinique du Dr Vasquez : méta-progression entre les runs.
import Phaser from 'phaser';
import { PALETTE, css } from '../theme';
import { animatedBackdrop, button, label, panel, title } from '../game/ui/ui';
import { RunController } from '../game/RunController';
import { buyUnlock, buyUpgrade, buyUtility, cumulativeFraction, gainFraction, isUnlocked, unlockCost, upgradeCostAt, utilityLevel, type PurchaseResult } from '../core/meta/meta';
import { ALERT_CORE_BONUS, ALERT_LEVELS, IMPLANT_PACKS, META_UPGRADES, PROTOCOLS, UTILITIES, type MetaUpgradeDef } from '../data/metaUpgrades';
import { WEAPONS } from '../data/weapons';
import { SKILLS } from '../data/skills';
import { DAMAGE_COLORS, DAMAGE_LABELS } from '../theme';
import { rowList, type ListRow } from '../game/ui/inventory';
import { dailySeed } from '../core/rng';
import { exportSave, importSave } from '../core/save/save';
import { writeRun } from '../game/persistence';
import { session } from '../game/session';
import { sfx } from '../game/audio/Sfx';

type Tab = 'upgrades' | 'arsenal' | 'protocols' | 'utilities' | 'alert';

const TABS: { id: Tab; label: string }[] = [
  { id: 'upgrades', label: 'AUGMENTATIONS' },
  { id: 'arsenal', label: 'ARSENAL' },
  { id: 'protocols', label: 'PROTOCOLES' },
  { id: 'utilities', label: 'UTILITAIRES' },
  { id: 'alert', label: 'ALERTE' },
];

const VASQUEZ = [
  '« Encore vous ? Votre dernier corps était presque rentable. »',
  '« Les Noyaux, c\'est ce qui reste de vous. Dépensez-les bien. »',
  '« Je ne garantis pas l\'implant. Je garantis la facture. »',
  '« HELIX a appelé. Il demande si vous comptez abandonner bientôt. »',
  '« Respirez. Ah, non, ce modèle ne respire pas. Pardon. »',
  '« Votre conscience a un léger glitch. Rien de grave. Probablement. »',
];

const INTRO = [
  'Néo-Kyoto, 2187. La Spire d\'Helix Corp perce les nuages acides.',
  'Au sommet : HELIX, l\'IA qui possède la ville, ses rues et ceux qui y vivent.',
  'Vous êtes un Runner. Quand votre corps meurt, votre conscience revient ici, à la Clinique.',
  '« Je suis le Dr Vasquez. Je recouds, je recâble, je facture. Les Noyaux que vous ramenez paient vos améliorations. »',
  '« Montez. Mourez. Recommencez. Et la prochaine fois, montez plus haut. »',
];

function fmtGain(def: MetaUpgradeDef, k: number): string {
  return def.totals
    .map((t) => {
      const v = t.total * k;
      const pct = def.unit === 'pct' || t.stat.endsWith('Pct') || t.stat === 'critChance' || t.stat === 'critDamage';
      return pct ? `+${(v * 100).toFixed(1).replace('.', ',')} %` : `+${v.toFixed(v < 10 ? 1 : 0).replace('.', ',')}`;
    })
    .join(' / ');
}

export class HubScene extends Phaser.Scene {
  private tab: Tab = 'upgrades';
  private layer!: Phaser.GameObjects.Container;
  private quip = '';

  constructor() {
    super('Hub');
  }

  create(): void {
    const run = RunController.get();
    this.input.setDefaultCursor('default');
    animatedBackdrop(this, PALETTE.cyan, PALETTE.violet);
    this.cameras.main.fadeIn(300, 0, 0, 0);
    sfx.ambience(0);
    this.quip = VASQUEZ[Math.floor(Math.random() * VASQUEZ.length)];
    this.render();
    if (!run.meta.introSeen) this.showIntro();
  }

  private save(): void {
    RunController.get().saveMeta();
  }

  private feedback(r: PurchaseResult): void {
    if (r === 'ok') {
      sfx.play('levelup');
      this.save();
    } else sfx.play('deny');
    this.render();
  }

  private render(): void {
    this.layer?.destroy(true);
    this.layer = this.add.container(0, 0);
    const run = RunController.get();
    const meta = run.meta;
    const W = this.scale.width;
    const H = this.scale.height;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.layer.add(o);
      return o;
    };
    add(title(this, 300, 40, 'CLINIQUE DU DR VASQUEZ', 26, PALETTE.cyan));
    add(label(this, 40, 66, this.quip, 13, PALETTE.grey));
    add(label(this, W - 40, 24, `◆ ${meta.cores} NOYAUX`, 22, PALETTE.magenta, [1, 0])).setShadow(0, 0, css(PALETTE.magenta), 12, true, true);
    const st = meta.stats;
    add(label(this, W - 40, 56, `Runs ${st.runs} · Victoires ${st.victories} · Meilleur secteur ${Math.min(4, st.bestSector)}`, 12, PALETTE.grey, [1, 0]));

    // Onglets
    TABS.forEach((t, i) => {
      if (t.id === 'alert' && meta.maxAlertLevel === 0 && meta.stats.victories === 0) return;
      const b = add(button(this, 130 + i * 205, 112, t.label, () => ((this.tab = t.id), this.render()), { width: 195, height: 36, size: 14, color: t.id === 'alert' ? PALETTE.danger : PALETTE.cyan }));
      b.setSelected(this.tab === t.id);
    });
    const g = add(this.add.graphics());
    panel(g, 30, 140, 1000, 500, PALETTE.cyan, 0.75);

    switch (this.tab) {
      case 'upgrades':
        this.renderUpgrades(add);
        break;
      case 'arsenal':
        this.renderArsenal(add);
        break;
      case 'protocols':
        this.renderProtocols(add);
        break;
      case 'utilities':
        this.renderUtilities(add);
        break;
      case 'alert':
        this.renderAlert(add);
        break;
    }

    // Actions (colonne de droite)
    const ax = 1155;
    const saved = run.hasSavedRun;
    add(button(this, ax, 180, saved ? 'CONTINUER LA RUN' : 'LANCER LA RUN', () => {
      if (saved) this.scene.start('Map');
      else run.startRun(this);
    }, { width: 220, height: 56, size: 17, color: PALETTE.magenta }));
    if (saved) {
      add(button(this, ax, 246, 'ABANDONNER', () => {
        if (window.confirm('Abandonner la run en cours ? Elle comptera comme une mort.')) run.abandonRun(this);
      }, { width: 220, size: 13, color: PALETTE.danger }));
    } else {
      add(button(this, ax, 246, 'DÉFI DU JOUR', () => run.startRun(this, dailySeed(), 'daily'), { width: 220, size: 14, color: PALETTE.yellow }));
    }
    add(button(this, ax, 310, 'CODEX', () => this.scene.start('Codex'), { width: 220, size: 14 }));
    add(button(this, ax, 360, 'PARAMÈTRES', () => this.scene.start('Settings', { back: 'Hub' }), { width: 220, size: 14 }));
    add(button(this, ax, 410, 'EXPORTER', () => this.exportCode(), { width: 220, size: 14, color: PALETTE.grey }));
    add(button(this, ax, 460, 'IMPORTER', () => this.importCode(), { width: 220, size: 14, color: PALETTE.grey }));
    add(button(this, ax, 510, 'MENU', () => this.scene.start('Menu'), { width: 220, size: 14, color: PALETTE.grey }));
    if (session.debug.enabled) add(label(this, ax, 560, 'MODE DEBUG', 12, PALETTE.danger, [0.5, 0]));
    if (meta.lastRun) {
      const lr = meta.lastRun;
      add(label(this, 40, H - 60, `Dernière run : ${lr.victory ? 'VICTOIRE' : `mort au secteur ${lr.sector} (${lr.cause})`} · +${lr.cores} noyaux`, 13, lr.victory ? PALETTE.green : PALETTE.grey));
    }
  }

  private renderUpgrades(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const meta = RunController.get().meta;
    add(label(this, 50, 156, 'Chaque niveau rapporte 20 % de moins que le précédent. Coût croissant.', 12, PALETTE.grey));
    const rows: ListRow[] = META_UPGRADES.map((def) => {
      const lvl = meta.upgrades[def.id] ?? 0;
      const max = lvl >= def.levels;
      const cost = max ? 0 : upgradeCostAt(def, lvl + 1);
      const current = fmtGain(def, cumulativeFraction(def, lvl));
      const next = max ? '' : `  → ${fmtGain(def, gainFraction(def, lvl + 1))}`;
      return {
        tag: `${lvl}/${def.levels}`,
        text: `${def.name} (${def.description}) ${lvl > 0 ? current : ''}${next}`,
        color: max ? PALETTE.yellow : PALETTE.cyan,
        right: max ? 'MAX' : `${cost} ◆`,
        rightColor: max ? PALETTE.yellow : meta.cores >= cost ? PALETTE.magenta : PALETTE.danger,
        disabled: max,
        onClick: () => this.feedback(buyUpgrade(meta, def.id)),
      };
    });
    for (const r of rowList(this, 50, 180, 960, rows, 42, 8)) add(r);
  }

  private renderArsenal(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const meta = RunController.get().meta;
    const unlockRow = (key: string, name: string, desc: string, color: number): ListRow => {
      const owned = isUnlocked(meta, key);
      const cost = unlockCost(key);
      return {
        tag: owned ? 'DÉBLOQUÉ' : 'VERROUILLÉ',
        text: `${name} — ${desc}`,
        color: owned ? color : PALETTE.grey,
        right: owned ? '✓' : `${cost} ◆`,
        rightColor: owned ? PALETTE.green : meta.cores >= cost ? PALETTE.magenta : PALETTE.danger,
        onClick: owned ? undefined : () => this.feedback(buyUnlock(meta, key)),
      };
    };
    add(label(this, 50, 156, 'ARMES (apparaissent dans le butin une fois débloquées)', 12, PALETTE.grey));
    const weapons = WEAPONS.filter((w) => w.unlockCost > 0).map((w) => unlockRow(`weapon:${w.id}`, w.name, DAMAGE_LABELS[w.type], DAMAGE_COLORS[w.type]));
    for (const r of rowList(this, 50, 176, 470, weapons, 30, 5)) add(r);
    add(label(this, 540, 156, 'COMPÉTENCES (clic sur une compétence débloquée : la choisir au départ)', 12, PALETTE.grey));
    const skills = SKILLS.map((s) => {
      const key = `skill:${s.id}`;
      const row = unlockRow(key, s.name, `${s.energyCost} énergie`, PALETTE.yellow);
      if (isUnlocked(meta, key)) {
        const chosen = meta.selectedSkill === s.id;
        row.tag = chosen ? 'CHOISIE' : 'DÉBLOQUÉE';
        row.right = chosen ? '★' : '';
        row.onClick = () => {
          meta.selectedSkill = chosen ? null : s.id;
          this.save();
          this.render();
        };
      }
      return row;
    });
    for (const r of rowList(this, 540, 176, 470, skills, 30, 5)) add(r);
    add(label(this, 540, 400, 'PAQUETS D\'IMPLANTS', 12, PALETTE.grey));
    const packs = IMPLANT_PACKS.map((p) => unlockRow(`pack:${p.id}`, p.name, 'nouveaux implants et synergie', PALETTE.green));
    for (const r of rowList(this, 540, 420, 470, packs, 30, 5)) add(r);
    add(label(this, 50, 600, meta.selectedSkill ? `Compétence de départ : ${SKILLS.find((s) => s.id === meta.selectedSkill)?.name}` : 'Compétence de départ : celle du protocole', 12, PALETTE.yellow));
  }

  private renderProtocols(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const meta = RunController.get().meta;
    add(label(this, 50, 156, 'Le protocole définit l\'équipement et les bonus de départ.', 12, PALETTE.grey));
    const rows: ListRow[] = PROTOCOLS.map((p) => {
      const key = `protocol:${p.id}`;
      const owned = isUnlocked(meta, key);
      const sel = meta.selectedProtocol === p.id;
      return {
        tag: sel ? 'ACTIF' : owned ? 'DISPONIBLE' : 'VERROUILLÉ',
        text: `${p.name} — ${p.description}`,
        color: owned ? p.color : PALETTE.grey,
        right: sel ? '★' : owned ? 'choisir' : `${p.cost} ◆`,
        rightColor: sel ? PALETTE.yellow : owned ? PALETTE.cyan : meta.cores >= p.cost ? PALETTE.magenta : PALETTE.danger,
        onClick: () => {
          if (!owned) {
            const r = buyUnlock(meta, key);
            if (r === 'ok') meta.selectedProtocol = p.id;
            this.feedback(r);
          } else {
            meta.selectedProtocol = p.id;
            this.save();
            sfx.play('uiConfirm');
            this.render();
          }
        },
      };
    });
    for (const r of rowList(this, 50, 180, 960, rows, 52, 10)) add(r);
  }

  private renderUtilities(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const meta = RunController.get().meta;
    const rows: ListRow[] = UTILITIES.map((u) => {
      const lvl = utilityLevel(meta, u.id);
      const max = lvl >= u.costs.length;
      const cost = max ? 0 : u.costs[lvl];
      return {
        tag: `${lvl}/${u.costs.length}`,
        text: `${u.name} — ${u.description}`,
        color: max ? PALETTE.yellow : PALETTE.green,
        right: max ? 'MAX' : `${cost} ◆`,
        rightColor: max ? PALETTE.yellow : meta.cores >= cost ? PALETTE.magenta : PALETTE.danger,
        disabled: max,
        onClick: () => this.feedback(buyUtility(meta, u.id)),
      };
    });
    for (const r of rowList(this, 50, 180, 960, rows, 52, 10)) add(r);
  }

  private renderAlert(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const meta = RunController.get().meta;
    add(label(this, 50, 156, `Niveaux cumulatifs. +${Math.round(ALERT_CORE_BONUS * 100)} % de Noyaux par niveau. Gagnez une run pour débloquer le suivant.`, 12, PALETTE.grey));
    const rows: ListRow[] = [{ level: 0, name: 'Standard', description: 'Aucun modificateur' }, ...ALERT_LEVELS].map((a) => {
      const avail = a.level <= meta.maxAlertLevel;
      const sel = meta.alertLevel === a.level;
      return {
        tag: `NIVEAU ${a.level}`,
        text: `${a.name} — ${a.description}`,
        color: avail ? (a.level === 0 ? PALETTE.cyan : PALETTE.danger) : PALETTE.grey,
        right: sel ? '★' : avail ? `+${Math.round(a.level * ALERT_CORE_BONUS * 100)} %` : '🔒',
        rightColor: sel ? PALETTE.yellow : PALETTE.magenta,
        disabled: !avail,
        onClick: () => {
          meta.alertLevel = a.level;
          this.save();
          this.render();
        },
      };
    });
    for (const r of rowList(this, 50, 176, 960, rows, 36, 5)) add(r);
  }

  private showIntro(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const c = this.add.container(0, 0).setDepth(100);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.88);
    g.fillRect(0, 0, W, H);
    panel(g, W / 2 - 440, H / 2 - 190, 880, 380, PALETTE.cyan);
    c.add(g);
    let i = 0;
    const t = label(this, W / 2, H / 2 - 40, '', 19, PALETTE.white, [0.5, 0.5]);
    t.setWordWrapWidth(780).setAlign('center');
    const hint = label(this, W / 2, H / 2 + 140, 'Clic ou Entrée pour continuer', 12, PALETTE.grey, [0.5, 0.5]);
    c.add([t, hint]);
    const show = () => {
      t.setText(INTRO[i]);
      t.setColor(css(INTRO[i].startsWith('«') ? PALETTE.cyan : PALETTE.white));
    };
    const next = () => {
      i++;
      sfx.play('ui');
      if (i >= INTRO.length) {
        RunController.get().meta.introSeen = true;
        this.save();
        this.input.off('pointerdown', next);
        this.input.keyboard?.off('keydown-ENTER', next);
        c.destroy(true);
        return;
      }
      show();
    };
    show();
    this.input.on('pointerdown', next);
    this.input.keyboard?.on('keydown-ENTER', next);
  }

  private exportCode(): void {
    const run = RunController.get();
    const code = exportSave(run.meta, run.state);
    navigator.clipboard?.writeText(code).catch(() => undefined);
    window.prompt('Code de sauvegarde (copié dans le presse-papiers) :', code);
  }

  private importCode(): void {
    const code = window.prompt('Collez votre code de sauvegarde :');
    if (!code) return;
    try {
      const { meta, run: saved } = importSave(code);
      const run = RunController.get();
      run.meta = meta;
      run.state = saved;
      session.run = saved;
      run.saveMeta();
      writeRun(saved);
      sfx.play('levelup');
      this.render();
    } catch (e) {
      window.alert(`Import impossible : ${(e as Error).message}`);
    }
  }
}
