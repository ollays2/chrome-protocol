// HUD néon : PV, bouclier, énergie, armes, compétence, monnaies, minimap, barre de boss.
import Phaser from 'phaser';
import { FONT, PALETTE, css, DAMAGE_COLORS } from '../theme';
import type { RoomScene } from './RoomScene';
import { TILE, Tile } from '../core/map/roomGen';
import { RARITY_COLORS } from '../theme';
import { keyLabel } from '../game/input/InputManager';
import { settings } from '../game/settings';
import { ItemCard } from '../game/ui/ItemCard';
import type { GroundItem } from '../game/systems/GroundLoot';

export class HudScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private texts: Record<string, Phaser.GameObjects.Text> = {};
  private mini!: Phaser.GameObjects.Graphics;
  private dmgFlash = 0;
  private lastHp = -1;
  private card: ItemCard | null = null;
  private cardFor: GroundItem | null = null;

  constructor() {
    super('Hud');
  }

  private text(key: string, x: number, y: number, size = 14, color: number = PALETTE.white, origin: [number, number] = [0, 0]): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, '', { fontFamily: FONT, fontSize: `${size}px`, color: css(color), stroke: '#05060d', strokeThickness: 3 }).setOrigin(...origin);
    this.texts[key] = t;
    return t;
  }

  create(): void {
    this.g = this.add.graphics();
    this.mini = this.add.graphics();
    const W = this.scale.width;
    const H = this.scale.height;
    this.text('hp', 30, H - 92, 13);
    this.text('energy', 30, H - 40, 12, PALETTE.energy);
    this.text('w1', W - 330, H - 96, 15);
    this.text('w1ammo', W - 30, H - 96, 15, PALETTE.white, [1, 0]);
    this.text('w2', W - 330, H - 52, 12, PALETTE.grey);
    this.text('w2ammo', W - 30, H - 52, 12, PALETTE.grey, [1, 0]);
    this.text('skill', 380, H - 70, 13);
    this.text('skillKey', 350, H - 70, 13, PALETTE.yellow, [0.5, 0.5]);
    this.text('currency', 24, 18, 15);
    this.text('sector', 24, 44, 12, PALETTE.grey);
    this.text('status', W / 2, H - 120, 14, PALETTE.magenta, [0.5, 0.5]);
    this.text('boss', W / 2, 18, 16, PALETTE.white, [0.5, 0]);
    this.text('wave', W / 2, 70, 13, PALETTE.grey, [0.5, 0]);
    this.text('implants', 24, 66, 12, PALETTE.cyan);
    this.text('hint', W / 2, H - 150, 15, PALETTE.cyan, [0.5, 0.5]);
  }

  update(): void {
    const room = this.scene.get('Room') as RoomScene;
    if (!room || !room.player || !room.scene.isActive() && !room.scene.isPaused()) {
      this.setVisibleAll(false);
      return;
    }
    this.setVisibleAll(true);
    const p = room.player;
    const g = this.g;
    g.clear();
    const W = this.scale.width;
    const H = this.scale.height;
    const s = p.stats;

    // Vignette rouge quand on perd des PV
    if (this.lastHp >= 0 && p.hp < this.lastHp) this.dmgFlash = 1;
    this.lastHp = p.hp;
    if (this.dmgFlash > 0) {
      this.dmgFlash = Math.max(0, this.dmgFlash - 0.05);
      g.lineStyle(60, PALETTE.danger, 0.25 * this.dmgFlash);
      g.strokeRect(0, 0, W, H);
    }
    if (p.hp / s.maxHp < 0.3 && !p.dead) {
      const a = 0.08 + 0.06 * Math.sin(room.now * 6);
      g.lineStyle(40, PALETTE.danger, a);
      g.strokeRect(0, 0, W, H);
    }

    // --- Panneau vital (bas gauche)
    const px = 24;
    const py = H - 100;
    this.panel(px - 8, py - 10, 310, 92);
    this.bar(px, py + 22, 280, 16, p.hp / s.maxHp, PALETTE.hp);
    if (s.maxShield > 0) this.bar(px, py + 42, 280 * Math.min(1, s.maxShield / s.maxHp), 8, p.shield / s.maxShield, PALETTE.shield);
    this.bar(px, py + 66, 200, 7, p.energy / s.maxEnergy, PALETTE.energy);
    this.texts.hp.setText(`PV ${Math.ceil(p.hp)}/${Math.round(s.maxHp)}   BOUCLIER ${Math.ceil(p.shield)}`);
    this.texts.energy.setText(`ÉNERGIE ${Math.floor(p.energy)}`).setPosition(px + 210, py + 60);
    // Charges de dash
    for (let i = 0; i < s.dashCharges; i++) {
      const filled = i < p.dashCharges;
      g.fillStyle(filled ? PALETTE.cyan : PALETTE.grid, filled ? 0.9 : 0.6);
      g.fillRect(px + 210 + i * 18, py + 42, 14, 8);
    }

    // --- Compétence
    const sk = p.skill;
    const sx = 350;
    const sy = H - 70;
    this.panel(sx - 28, sy - 28, 210, 56);
    if (sk) {
      const cd = sk.cooldownLeft / sk.cooldown(p);
      const ready = sk.canUse(p);
      g.lineStyle(3, ready ? PALETTE.yellow : PALETTE.grey, 1);
      g.strokeCircle(sx, sy, 18);
      if (cd > 0) {
        g.fillStyle(PALETTE.grey, 0.4);
        g.slice(sx, sy, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cd, false);
        g.fillPath();
      }
      this.texts.skillKey.setText(keyLabel('KeyE', settings.keyboardLayout)).setPosition(sx, sy);
      const lock = p.skillLock > 0 ? '  [PIRATÉE]' : '';
      this.texts.skill.setText(`${sk.def.name}${lock}\n${sk.def.energyCost} énergie`).setColor(p.skillLock > 0 ? css(PALETTE.magenta) : css(ready ? PALETTE.white : PALETTE.grey)).setPosition(sx + 26, sy - 16);
    } else {
      this.texts.skill.setText('Aucune compétence');
      this.texts.skillKey.setText('');
    }

    // --- Armes (bas droite)
    const wx = W - 340;
    const wy = H - 104;
    this.panel(wx - 6, wy - 6, 322, 94);
    const slots = [p.weapons[0], p.weapons[1]];
    slots.forEach((wc, i) => {
      const nameT = i === 0 ? this.texts.w1 : this.texts.w2;
      const ammoT = i === 0 ? this.texts.w1ammo : this.texts.w2ammo;
      const y = i === 0 ? wy + 26 : wy + 70;
      if (!wc) {
        nameT.setText(i === 0 ? '—' : 'Secondaire : —');
        ammoT.setText('');
        return;
      }
      const lvl = wc.item.level > 0 ? ` +${wc.item.level}` : '';
      nameT.setText(`${i === 0 ? '' : '◂ '}${wc.def.name}${lvl}`).setColor(css(RARITY_COLORS[wc.item.rarity]));
      g.fillStyle(DAMAGE_COLORS[wc.stats.type], 1);
      g.fillCircle(wx + 2, y - (i === 0 ? 18 : 12), 4);
      if (wc.reloadLeft > 0) {
        const r = 1 - wc.reloadLeft / wc.reloadTime(p);
        ammoT.setText(wc.def.behavior === 'stream' ? 'SURCHAUFFE' : 'RECHARGE');
        this.bar(wx + 8, y, 300, 4, r, PALETTE.orange);
      } else if (wc.usesAmmo) {
        ammoT.setText(`${wc.ammo}/${wc.stats.magazine}`);
        this.bar(wx + 8, y, 300, 4, wc.ammo / wc.stats.magazine, i === 0 ? PALETTE.cyan : PALETTE.grey);
      } else {
        ammoT.setText('∞');
      }
      if (wc.isCharging) this.bar(wx + 8, y - 8, 300, 4, wc.chargeRatio(), PALETTE.white);
    });

    // --- Monnaies et secteur (haut gauche)
    const st = room.run.state;
    if (st) {
      this.texts.currency.setText(`₵ ${st.credits}   ⚙ ${st.scrap}   ◆ ${st.cores}`);
      this.texts.sector.setText(`SECTEUR ${room.sector} · ${room.sectorDef.name.toUpperCase()}`);
    }
    this.texts.implants.setText(room.run.hudImplantsText?.() ?? '');

    // --- Statuts
    const st2: string[] = [];
    if (p.overdriveTimer > 0) st2.push(`SURCHARGE ${p.overdriveTimer.toFixed(1)}s`);
    if (p.cloaked) st2.push(`CAMOUFLÉ ${p.cloakTimer.toFixed(1)}s`);
    if (p.deflectTimer > 0) st2.push(`DÉVIATION ${p.deflectTimer.toFixed(1)}s`);
    if (p.skillLock > 0) st2.push(`COMPÉTENCE PIRATÉE ${p.skillLock.toFixed(1)}s`);
    this.texts.status.setText(st2.join('   '));

    // --- Boss
    const boss = room.bossEnemy;
    if (boss && !boss.dead) {
      const bw = 560;
      const bx = W / 2 - bw / 2;
      this.panel(bx - 8, 10, bw + 16, 50);
      this.bar(bx, 40, bw, 12, boss.hp / boss.maxHp, PALETTE.magenta);
      if (boss.maxShield > 0) this.bar(bx, 54, bw, 4, boss.shield / boss.maxShield, PALETTE.shield);
      const phase = (boss.bossData.phase as number) ?? 1;
      this.texts.boss.setText(`${boss.displayName.toUpperCase()}  ·  PHASE ${phase}`);
    } else this.texts.boss.setText('');

    // --- Vague
    if (!room.cleared && room.waves.length > 0 && room.waveIndex >= 0) {
      const alive = room.enemies.filter((e) => !e.dead && e.team === 'enemy').length;
      this.texts.wave.setText(`VAGUE ${Math.min(room.waveIndex + 1, room.waves.length)}/${room.waves.length}  ·  ${alive} hostiles`);
    } else this.texts.wave.setText(room.cleared && !room.bossEnemy ? '' : '');
    this.texts.hint.setText(room.run.hudHint?.(room) ?? '');

    this.updateCard(room);
    this.drawMinimap(room);
  }

  /** Carte de l'objet au sol le plus proche, comparée à l'équipement actuel. */
  private updateCard(room: RoomScene): void {
    const near = room.player.dead ? null : room.loot.near;
    if (near === this.cardFor) return;
    this.card?.destroy();
    this.card = null;
    this.cardFor = near;
    if (!near) return;
    const st = room.run.state;
    const item = near.item;
    const current = item.kind === 'armor' ? st?.armor ?? null : room.player.weapons[1] ? room.player.weapons[0]?.item ?? null : null;
    const target = item.kind === 'armor' ? 'remplace l\'armure' : room.player.weapons[1] ? 'remplace l\'arme principale' : 'emplacement secondaire libre';
    this.card = new ItemCard(this, 0, 0, item, current, 'OBJET AU SOL', `[${keyLabel('KeyF')}] Équiper (${target})`);
    this.card.placeNear(this.scale.width / 2 + 60, this.scale.height / 2 - this.card.height_ - 30);
  }

  private drawMinimap(room: RoomScene): void {
    const m = this.mini;
    m.clear();
    const layout = room.arena.layout;
    const scale = 5;
    const W = this.scale.width;
    const mw = layout.cols * scale;
    const mh = layout.rows * scale;
    const x0 = W - mw - 20;
    const y0 = 16;
    m.fillStyle(0x000000, 0.6);
    m.fillRect(x0 - 4, y0 - 4, mw + 8, mh + 8);
    m.lineStyle(1, room.sectorDef.color, 0.6);
    m.strokeRect(x0 - 4, y0 - 4, mw + 8, mh + 8);
    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        const t = layout.tiles[r * layout.cols + c];
        if (t === Tile.Wall) {
          m.fillStyle(room.sectorDef.color, 0.35);
          m.fillRect(x0 + c * scale, y0 + r * scale, scale, scale);
        } else if (t === Tile.Cover) {
          m.fillStyle(room.sectorDef.accent, 0.4);
          m.fillRect(x0 + c * scale, y0 + r * scale, scale, scale);
        }
      }
    }
    for (const e of room.enemies) {
      if (e.dead || (e.cloaked && e.alpha < 0.3)) continue;
      m.fillStyle(e.team === 'enemy' ? (e.isElite || e.isBoss ? PALETTE.orange : PALETTE.danger) : PALETTE.green, 1);
      m.fillCircle(x0 + (e.x / TILE) * scale, y0 + (e.y / TILE) * scale, e.isBoss ? 4 : 2);
    }
    m.fillStyle(PALETTE.cyan, 1);
    m.fillCircle(x0 + (room.player.x / TILE) * scale, y0 + (room.player.y / TILE) * scale, 3);
    const extra = room.run.minimapExtra?.();
    if (extra) extra(m, x0, y0 + mh + 14);
  }

  private panel(x: number, y: number, w: number, h: number): void {
    const g = this.g;
    g.fillStyle(PALETTE.bgPanel, 0.75);
    g.fillRect(x, y, w, h);
    g.lineStyle(1, PALETTE.cyan, 0.35);
    g.strokeRect(x, y, w, h);
    g.lineStyle(2, PALETTE.cyan, 0.9);
    g.lineBetween(x, y, x + 14, y);
    g.lineBetween(x, y, x, y + 14);
    g.lineBetween(x + w, y + h, x + w - 14, y + h);
    g.lineBetween(x + w, y + h, x + w, y + h - 14);
  }

  private bar(x: number, y: number, w: number, h: number, ratio: number, color: number): void {
    const g = this.g;
    const r = Phaser.Math.Clamp(ratio, 0, 1);
    g.fillStyle(0x000000, 0.6);
    g.fillRect(x, y, w, h);
    g.fillStyle(color, 0.25);
    g.fillRect(x, y - 2, w * r, h + 4);
    g.fillStyle(color, 1);
    g.fillRect(x, y, w * r, h);
    g.fillStyle(0xffffff, 0.35);
    g.fillRect(x, y, w * r, Math.max(1, h * 0.3));
  }

  private setVisibleAll(v: boolean): void {
    this.g.setVisible(v);
    this.mini.setVisible(v);
    for (const t of Object.values(this.texts)) t.setVisible(v);
    this.card?.setVisible(v);
  }
}
