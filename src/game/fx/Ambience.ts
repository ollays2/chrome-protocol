// Ambiance visuelle propre à chaque secteur (particules d'arrière-plan, fixes à l'écran).
//  1 Bas-fonds : pluie acide · 2 Laboratoires : spores flottantes
//  3 Usine : braises montantes · 4 Cœur d'HELIX : colonnes de données glitchées
import Phaser from 'phaser';
import { settings } from '../settings';

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  a: number;
}

export class Ambience {
  private g: Phaser.GameObjects.Graphics;
  private motes: Mote[] = [];
  private t = 0;

  constructor(
    private scene: Phaser.Scene,
    private sector: number,
    private color: number,
    private accent: number,
  ) {
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(50).setBlendMode(Phaser.BlendModes.ADD);
    const n = settings.reducedEffects ? 0 : sector === 1 ? 90 : sector === 4 ? 26 : 45;
    for (let i = 0; i < n; i++) this.motes.push(this.spawn(true));
  }

  private spawn(anywhere: boolean): Mote {
    const W = this.scene.scale.width;
    const H = this.scene.scale.height;
    const r = Math.random;
    switch (this.sector) {
      case 1:
        return { x: r() * W * 1.2, y: anywhere ? r() * H : -20, vx: -120, vy: 700 + r() * 300, len: 10 + r() * 14, a: 0.12 + r() * 0.15 };
      case 2:
        return { x: r() * W, y: anywhere ? r() * H : H + 10, vx: (r() - 0.5) * 20, vy: -(10 + r() * 25), len: 1.5 + r() * 2.5, a: 0.15 + r() * 0.25 };
      case 3:
        return { x: r() * W, y: anywhere ? r() * H : H + 10, vx: (r() - 0.5) * 40, vy: -(60 + r() * 90), len: 1 + r() * 2, a: 0.3 + r() * 0.4 };
      default:
        return { x: Math.floor(r() * 40) * 32, y: anywhere ? r() * H : -60, vx: 0, vy: 200 + r() * 300, len: 30 + r() * 80, a: 0.08 + r() * 0.12 };
    }
  }

  update(dt: number): void {
    const g = this.g;
    g.clear();
    if (settings.reducedEffects) return;
    this.t += dt;
    const W = this.scene.scale.width;
    const H = this.scene.scale.height;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y > H + 80 || m.y < -80 || m.x < -60 || m.x > W + 60) {
        this.motes[i] = this.spawn(false);
        continue;
      }
      switch (this.sector) {
        case 1:
          g.lineStyle(1, this.color, m.a);
          g.lineBetween(m.x, m.y, m.x + m.vx * 0.02, m.y - m.len);
          break;
        case 2:
          g.fillStyle(i % 3 === 0 ? this.accent : this.color, m.a * (0.6 + 0.4 * Math.sin(this.t * 2 + i)));
          g.fillCircle(m.x + Math.sin(this.t + i) * 6, m.y, m.len);
          break;
        case 3:
          g.fillStyle(i % 2 ? this.color : this.accent, m.a * (0.5 + 0.5 * Math.sin(this.t * 9 + i)));
          g.fillRect(m.x, m.y, m.len, m.len);
          break;
        default: {
          // Colonnes de « données » avec sauts glitch occasionnels
          const jump = Math.random() < 0.01 ? (Math.random() - 0.5) * 60 : 0;
          g.fillStyle(i % 2 ? this.color : this.accent, m.a);
          for (let k = 0; k < m.len; k += 8) g.fillRect(m.x + jump, m.y - k, 3, 4);
        }
      }
    }
  }

  destroy(): void {
    this.g.destroy();
  }
}
