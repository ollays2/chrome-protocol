// Génération de toutes les textures du jeu en code : formes vectorielles néon.
// Le halo est obtenu en superposant des tracés de plus en plus larges et transparents.
import Phaser from 'phaser';
import { DAMAGE_COLORS, PALETTE } from '../../theme';
import { DAMAGE_TYPES } from '../../core/types';

type Pt = { x: number; y: number };

function regular(n: number, r: number, rot = 0, cx = 0, cy = 0): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

function star(n: number, r1: number, r2: number, rot = 0): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? r1 : r2;
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return pts;
}

/** Dessine un polygone néon : remplissage léger, halo en couches, trait, cœur blanc. */
function neonPoly(g: Phaser.GameObjects.Graphics, pts: Pt[], color: number, ox: number, oy: number, width = 2.5, fillAlpha = 0.18, glow = 4) {
  const shifted = pts.map((p) => new Phaser.Math.Vector2(p.x + ox, p.y + oy));
  g.fillStyle(color, fillAlpha);
  g.fillPoints(shifted, true);
  for (let i = glow; i >= 1; i--) {
    g.lineStyle(width + i * 3, color, 0.07);
    g.strokePoints(shifted, true, true);
  }
  g.lineStyle(width, color, 1);
  g.strokePoints(shifted, true, true);
  g.lineStyle(Math.max(1, width * 0.35), 0xffffff, 0.75);
  g.strokePoints(shifted, true, true);
}

function neonCircle(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, width = 2.5, fillAlpha = 0.18, glow = 4) {
  g.fillStyle(color, fillAlpha);
  g.fillCircle(x, y, r);
  for (let i = glow; i >= 1; i--) {
    g.lineStyle(width + i * 3, color, 0.07);
    g.strokeCircle(x, y, r);
  }
  g.lineStyle(width, color, 1);
  g.strokeCircle(x, y, r);
  g.lineStyle(Math.max(1, width * 0.35), 0xffffff, 0.7);
  g.strokeCircle(x, y, r);
}

/** Disque lumineux doux (dégradé radial simulé par cercles concentriques). */
function softDot(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, core = 0xffffff) {
  const steps = 10;
  for (let i = steps; i >= 1; i--) {
    const t = i / steps;
    g.fillStyle(color, 0.06 + (1 - t) * 0.12);
    g.fillCircle(x, y, r * t);
  }
  g.fillStyle(core, 0.95);
  g.fillCircle(x, y, r * 0.28);
}

function make(scene: Phaser.Scene, key: string, size: number, draw: (g: Phaser.GameObjects.Graphics, c: number) => void, h = size) {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g, size / 2);
  g.generateTexture(key, size, h);
  g.destroy();
}

export function generateTextures(scene: Phaser.Scene): void {
  // --- Joueur : chevron pointant vers la droite (angle 0)
  make(scene, 'player', 72, (g, c) => {
    neonPoly(g, [{ x: 20, y: 0 }, { x: -14, y: -15 }, { x: -7, y: 0 }, { x: -14, y: 15 }], PALETTE.cyan, c, c, 3, 0.25, 5);
    softDot(g, c - 2, c, 7, PALETTE.magenta);
  });
  make(scene, 'player_shadow', 72, (g, c) => {
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(c, c + 6, 40, 18);
  });

  // --- Ennemis
  make(scene, 'enemy_security_drone', 48, (g, c) => {
    neonPoly(g, regular(4, 12, 0), PALETTE.cyan, c, c, 2.5);
    softDot(g, c, c, 4, PALETTE.cyan);
  });
  make(scene, 'enemy_cyborg_soldier', 60, (g, c) => {
    neonPoly(g, regular(6, 17, Math.PI / 6), PALETTE.orange, c, c, 3);
    neonPoly(g, [{ x: 8, y: -4 }, { x: 22, y: -4 }, { x: 22, y: 4 }, { x: 8, y: 4 }], PALETTE.orange, c, c, 2, 0.4, 2);
  });
  make(scene, 'enemy_sniper', 64, (g, c) => {
    neonPoly(g, [{ x: 18, y: 0 }, { x: -12, y: -12 }, { x: -12, y: 12 }], PALETTE.violet, c, c, 2.5);
    neonPoly(g, [{ x: 10, y: -2 }, { x: 28, y: -2 }, { x: 28, y: 2 }, { x: 10, y: 2 }], PALETTE.violet, c, c, 1.5, 0.5, 2);
  });
  make(scene, 'enemy_kamikaze', 52, (g, c) => {
    neonPoly(g, star(8, 16, 9, 0), PALETTE.danger, c, c, 2.5);
    softDot(g, c, c, 6, PALETTE.orange);
  });
  make(scene, 'enemy_nanobot_swarm', 24, (g, c) => {
    neonPoly(g, regular(3, 6, 0), 0x7dff4a, c, c, 1.6, 0.4, 2);
  });
  make(scene, 'enemy_hacker', 56, (g, c) => {
    neonPoly(g, regular(4, 15, Math.PI / 4), PALETTE.magenta, c, c, 2.5);
    neonCircle(g, c, c, 6, PALETTE.magenta, 1.5, 0.5, 2);
  });
  make(scene, 'enemy_heavy_mech', 96, (g, c) => {
    neonPoly(g, regular(8, 32, Math.PI / 8), PALETTE.yellow, c, c, 3.5, 0.15, 5);
    neonPoly(g, regular(4, 14, Math.PI / 4), PALETTE.orange, c, c, 2.5, 0.3, 2);
    neonPoly(g, [{ x: 18, y: -6 }, { x: 40, y: -6 }, { x: 40, y: 6 }, { x: 18, y: 6 }], PALETTE.yellow, c, c, 2, 0.4, 2);
  });

  // --- Boss
  make(scene, 'enemy_sentinel', 128, (g, c) => {
    neonPoly(g, regular(6, 46, 0), PALETTE.yellow, c, c, 4, 0.15, 6);
    neonPoly(g, regular(6, 30, Math.PI / 6), PALETTE.orange, c, c, 3, 0.2, 3);
    neonPoly(g, [{ x: 24, y: -10 }, { x: 60, y: -10 }, { x: 60, y: 10 }, { x: 24, y: 10 }], PALETTE.yellow, c, c, 2.5, 0.4, 2);
    softDot(g, c, c, 12, PALETTE.danger);
  });
  make(scene, 'enemy_swarm_queen', 112, (g, c) => {
    neonPoly(g, star(10, 44, 26, 0), 0x7dff4a, c, c, 3, 0.15, 5);
    neonPoly(g, regular(3, 20, 0), PALETTE.green, c, c, 2.5, 0.3, 3);
    softDot(g, c, c, 10, 0x7dff4a);
  });
  make(scene, 'enemy_spectre', 72, (g, c) => {
    neonPoly(g, [{ x: 26, y: 0 }, { x: -10, y: -18 }, { x: -2, y: 0 }, { x: -10, y: 18 }], PALETTE.violet, c, c, 3, 0.2, 5);
    neonPoly(g, [{ x: 12, y: -3 }, { x: 34, y: -1 }, { x: 12, y: 3 }], PALETTE.white, c, c, 1.5, 0.6, 2);
  });
  make(scene, 'enemy_helix', 144, (g, c) => {
    neonCircle(g, c, c, 56, PALETTE.magenta, 3.5, 0.1, 6);
    neonPoly(g, regular(3, 40, -Math.PI / 2), PALETTE.cyan, c, c, 3, 0.15, 4);
    neonPoly(g, regular(3, 40, Math.PI / 2), PALETTE.magenta, c, c, 3, 0.15, 4);
    softDot(g, c, c, 16, PALETTE.white);
  });
  make(scene, 'helix_node', 56, (g, c) => {
    neonPoly(g, regular(4, 18, Math.PI / 4), PALETTE.cyan, c, c, 2.5, 0.25, 4);
    softDot(g, c, c, 6, PALETTE.cyan);
  });

  // --- Projectiles du joueur : un par type de dégâts
  for (const t of DAMAGE_TYPES) {
    const col = DAMAGE_COLORS[t];
    make(scene, `bullet_${t}`, 40, (g, c) => {
      for (let i = 4; i >= 1; i--) {
        g.fillStyle(col, 0.08);
        g.fillRoundedRect(c - 14 - i * 2, c - 3 - i * 1.5, 28 + i * 4, 6 + i * 3, 3 + i);
      }
      g.fillStyle(col, 1);
      g.fillRoundedRect(c - 12, c - 2.5, 24, 5, 2.5);
      g.fillStyle(0xffffff, 0.9);
      g.fillRoundedRect(c - 8, c - 1.2, 18, 2.4, 1.2);
    }, 20);
    make(scene, `orb_${t}`, 32, (g, c) => softDot(g, c, c, 12, col));
  }
  // Projectiles ennemis : orbes orange/rouge bien lisibles
  make(scene, 'enemy_bullet', 28, (g, c) => {
    softDot(g, c, c, 11, PALETTE.danger, 0xffe0c0);
  });
  make(scene, 'enemy_bullet_big', 44, (g, c) => {
    softDot(g, c, c, 18, PALETTE.orange, 0xffffff);
  });
  make(scene, 'missile', 32, (g, c) => {
    neonPoly(g, [{ x: 10, y: 0 }, { x: -6, y: -5 }, { x: -6, y: 5 }], PALETTE.orange, c, c, 2, 0.5, 3);
  });
  make(scene, 'grenade', 28, (g, c) => {
    neonCircle(g, c, c, 6, DAMAGE_COLORS.emp, 2, 0.5, 3);
  });

  // --- Objets au sol (teintés selon la rareté)
  make(scene, 'loot_weapon', 48, (g, c) => {
    neonPoly(g, [{ x: -14, y: -4 }, { x: 12, y: -4 }, { x: 14, y: 0 }, { x: 12, y: 4 }, { x: -4, y: 4 }, { x: -6, y: 12 }, { x: -12, y: 12 }, { x: -10, y: 4 }, { x: -14, y: 4 }], 0xffffff, c, c, 2, 0.3, 3);
  });
  make(scene, 'loot_armor', 48, (g, c) => {
    neonPoly(g, [{ x: 0, y: -14 }, { x: 12, y: -8 }, { x: 10, y: 8 }, { x: 0, y: 15 }, { x: -10, y: 8 }, { x: -12, y: -8 }], 0xffffff, c, c, 2, 0.3, 3);
  });
  make(scene, 'loot_chest', 64, (g, c) => {
    neonPoly(g, [{ x: -22, y: -12 }, { x: 22, y: -12 }, { x: 22, y: 14 }, { x: -22, y: 14 }], 0xffffff, c, c, 2.5, 0.25, 4);
    neonPoly(g, [{ x: -22, y: -2 }, { x: 22, y: -2 }], 0xffffff, c, c, 1.5, 0, 2);
    neonPoly(g, [{ x: -4, y: -6 }, { x: 4, y: -6 }, { x: 4, y: 4 }, { x: -4, y: 4 }], 0xffffff, c, c, 1.5, 0.6, 2);
  });

  // --- Particules et effets
  make(scene, 'spark', 16, (g, c) => softDot(g, c, c, 7, 0xffffff));
  make(scene, 'pixel', 4, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 4, 4);
  });
  make(scene, 'shard', 12, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(0, 6, 12, 3, 12, 9);
  });
  make(scene, 'ring', 128, (g, c) => {
    for (let i = 3; i >= 1; i--) {
      g.lineStyle(3 + i * 4, 0xffffff, 0.08);
      g.strokeCircle(c, c, 56);
    }
    g.lineStyle(3, 0xffffff, 1);
    g.strokeCircle(c, c, 56);
  });
  make(scene, 'disc', 128, (g, c) => {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(c, c, 62);
  });
  make(scene, 'glow', 128, (g, c) => softDot(g, c, c, 62, 0xffffff, 0xffffff));
  make(scene, 'crosshair', 40, (g, c) => {
    g.lineStyle(2, PALETTE.cyan, 1);
    g.strokeCircle(c, c, 10);
    g.lineBetween(c - 18, c, c - 13, c);
    g.lineBetween(c + 13, c, c + 18, c);
    g.lineBetween(c, c - 18, c, c - 13);
    g.lineBetween(c, c + 13, c, c + 18);
    g.fillStyle(PALETTE.magenta, 1);
    g.fillCircle(c, c, 2);
  });
}
