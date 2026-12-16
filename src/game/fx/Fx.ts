// Ressenti des coups : screen shake, hit-stop, particules, anneaux, nombres de dégâts.
import Phaser from 'phaser';
import { settings } from '../settings';
import { FONT, css } from '../../theme';

interface DamageText extends Phaser.GameObjects.Text {
  vy: number;
  life: number;
  maxLife: number;
}

export class Fx {
  private emitters = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();
  private texts: DamageText[] = [];
  private textPool: DamageText[] = [];
  hitStopLeft = 0;
  private trail: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(private scene: Phaser.Scene) {
    this.trail = scene.add.particles(0, 0, 'spark', {
      lifespan: 160,
      scale: { start: 0.55, end: 0 },
      alpha: { start: 0.6, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    });
    this.trail.setDepth(4);
  }

  get reduced(): boolean {
    return settings.reducedEffects;
  }

  /** Émetteur générique par texture (teinte passée à chaque émission). */
  private emitter(texture: string, speed: number): Phaser.GameObjects.Particles.ParticleEmitter {
    const key = `${texture}:${speed}`;
    let e = this.emitters.get(key);
    if (!e) {
      e = this.scene.add.particles(0, 0, texture, {
        lifespan: { min: 250, max: 550 },
        speed: { min: 60 * speed, max: 260 * speed },
        scale: { start: 0.7, end: 0 },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      });
      e.setDepth(20);
      this.emitters.set(key, e);
    }
    return e;
  }

  burst(x: number, y: number, color: number, count = 10, speed = 1, texture = 'spark'): void {
    const n = this.reduced ? Math.ceil(count / 3) : count;
    // Vitesse arrondie par paliers pour réutiliser les émetteurs
    const e = this.emitter(texture, Math.max(0.25, Math.round(speed * 4) / 4));
    e.particleTint = color;
    e.explode(n, x, y);
  }

  trailAt(x: number, y: number, color: number): void {
    if (this.reduced) return;
    this.trail.particleTint = color;
    this.trail.emitParticleAt(x, y, 1);
  }

  /** Onde circulaire qui s'agrandit (explosions, compétences). */
  ring(x: number, y: number, radius: number, color: number, duration = 300, depth = 15): void {
    const r = this.scene.add.image(x, y, 'ring').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
    r.setScale(0.1);
    this.scene.tweens.add({ targets: r, scale: radius / 56, alpha: 0, duration, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
  }

  /** Flash lumineux bref (explosions). */
  flashAt(x: number, y: number, radius: number, color: number, duration = 180): void {
    const g = this.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(14);
    g.setScale((radius * 2) / 128);
    this.scene.tweens.add({ targets: g, alpha: 0, scale: g.scale * 1.3, duration, onComplete: () => g.destroy() });
  }

  shake(intensity: number, duration = 120): void {
    const k = settings.screenShake * (this.reduced ? 0.3 : 1);
    if (k <= 0) return;
    this.scene.cameras.main.shake(duration, Math.min(0.03, intensity * 0.004 * k), false);
  }

  /** Gel bref de l'action pour accentuer un impact. */
  hitStop(ms: number): void {
    if (this.reduced) ms *= 0.5;
    this.hitStopLeft = Math.max(this.hitStopLeft, ms);
  }

  damageNumber(x: number, y: number, amount: number, color: number, crit = false, suffix = ''): void {
    if (!settings.showDamageNumbers) return;
    let t = this.textPool.pop();
    if (!t) {
      t = this.scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', stroke: '#05060d', strokeThickness: 4 }) as DamageText;
      t.setOrigin(0.5).setDepth(50);
    }
    t.setActive(true).setVisible(true);
    t.setText(`${amount}${crit ? '!' : ''}${suffix}`);
    t.setFontSize(crit ? 22 : 15);
    t.setColor(css(color));
    t.setPosition(x + Phaser.Math.Between(-10, 10), y - 10);
    t.setAlpha(1).setScale(crit ? 1.4 : 1);
    t.vy = crit ? -90 : -60;
    t.life = t.maxLife = crit ? 0.8 : 0.6;
    this.texts.push(t);
  }

  floatText(x: number, y: number, text: string, color: number, size = 14): void {
    this.damageNumber(x, y, 0, color);
    const t = this.texts[this.texts.length - 1];
    if (!t) return;
    t.setText(text).setFontSize(size);
    t.life = t.maxLife = 1.1;
    t.vy = -40;
  }

  update(dt: number): void {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.92;
      if (t.scale > 1) t.setScale(Math.max(1, t.scale - dt * 3));
      t.setAlpha(Math.min(1, (t.life / t.maxLife) * 2));
      if (t.life <= 0) {
        t.setActive(false).setVisible(false);
        this.texts.splice(i, 1);
        this.textPool.push(t);
      }
    }
  }
}
