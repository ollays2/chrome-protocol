// Sons synthétisés avec la Web Audio API : aucun fichier audio.
import { settings } from '../settings';
import type { DamageType } from '../../core/types';

type Wave = OscillatorType;

interface ToneOpts {
  wave?: Wave;
  freq: number;
  /** Fréquence finale (glissando exponentiel). */
  to?: number;
  dur: number;
  vol?: number;
  attack?: number;
  delay?: number;
  detune?: number;
}

export type SfxName =
  | 'shoot' | 'hit' | 'crit' | 'kill' | 'explosion' | 'dash' | 'pickup' | 'credits' | 'hurt' | 'shieldBreak'
  | 'reload' | 'skill' | 'ui' | 'uiConfirm' | 'deny' | 'charge' | 'telegraph' | 'door' | 'levelup'
  | 'bossRoar' | 'glitch' | 'melee' | 'zap' | 'freeze' | 'heal' | 'death';

class SfxEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<string, number>();

  /** À appeler suite à une interaction utilisateur (politique d'autoplay). */
  unlock(): void {
    if (!this.ctx) {
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 6;
        this.master.connect(comp).connect(this.ctx.destination);
        const len = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.applyVolume();
  }

  applyVolume(): void {
    if (this.master) this.master.gain.value = settings.masterVolume * settings.sfxVolume * 0.5;
    if (this.ambGain && this.ctx) this.ambGain.gain.setTargetAtTime(this.ambLevel(), this.ctx.currentTime, 0.3);
  }

  // --- Ambiance de secteur : nappe synthétique (2 oscillateurs désaccordés + filtre lent) ---
  private ambGain: GainNode | null = null;
  private ambNodes: AudioScheduledSourceNode[] = [];
  private ambKey = '';

  private ambLevel(): number {
    return settings.masterVolume * settings.musicVolume * 0.09;
  }

  /** Démarre (ou change) l'ambiance : 0 = clinique, 1..4 = secteurs. */
  ambience(sector: number): void {
    if (!this.ctx) return;
    const key = String(sector);
    if (key === this.ambKey) return;
    this.stopAmbience();
    this.ambKey = key;
    const ctx = this.ctx;
    // Fondamentales et couleurs : bas-fonds sombres, labos froids, usine industrielle, HELIX dissonant
    const presets: Record<number, { f: number[]; wave: OscillatorType; cutoff: number; lfo: number }> = {
      0: { f: [110, 164.8], wave: 'sine', cutoff: 900, lfo: 0.05 },
      1: { f: [55, 82.4, 110.5], wave: 'sawtooth', cutoff: 420, lfo: 0.08 },
      2: { f: [73.4, 110, 146.8], wave: 'triangle', cutoff: 1200, lfo: 0.15 },
      3: { f: [49, 51.9, 98], wave: 'square', cutoff: 300, lfo: 0.4 },
      4: { f: [61.7, 65.4, 92.5, 130.8], wave: 'sawtooth', cutoff: 650, lfo: 0.22 },
    };
    const pr = presets[sector] ?? presets[0];
    const out = ctx.createGain();
    out.gain.value = 0.0001;
    out.gain.setTargetAtTime(this.ambLevel(), ctx.currentTime, 1.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = pr.cutoff;
    filter.Q.value = 4;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = pr.lfo;
    lfoGain.gain.value = pr.cutoff * 0.5;
    lfo.connect(lfoGain).connect(filter.frequency);
    for (const f of pr.f) {
      const o = ctx.createOscillator();
      o.type = pr.wave;
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 14;
      const g = ctx.createGain();
      g.gain.value = 0.25;
      o.connect(g).connect(filter);
      o.start();
      this.ambNodes.push(o);
    }
    filter.connect(out).connect(ctx.destination);
    lfo.start();
    this.ambNodes.push(lfo);
    this.ambGain = out;
  }

  stopAmbience(): void {
    if (!this.ctx || !this.ambGain) return;
    const g = this.ambGain;
    const nodes = this.ambNodes;
    g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.4);
    setTimeout(() => {
      for (const n of nodes) n.stop();
      g.disconnect();
    }, 2000);
    this.ambGain = null;
    this.ambNodes = [];
    this.ambKey = '';
  }

  private tone(o: ToneOpts): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.wave ?? 'square';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.detune) osc.detune.value = o.detune;
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
    const vol = o.vol ?? 0.3;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (o.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(g).connect(this.master!);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.02);
  }

  private noise(dur: number, vol: number, filterFreq: number, filterTo?: number, type: BiquadFilterType = 'lowpass', delay = 0): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(filterFreq, t0);
    if (filterTo) f.frequency.exponentialRampToValueAtTime(filterTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.02);
  }

  /** Joue un son ; `minGap` limite la répétition (en s). */
  play(name: SfxName, opts: { type?: DamageType; pitch?: number; vol?: number } = {}): void {
    if (!this.ctx || !this.master || settings.masterVolume <= 0 || settings.sfxVolume <= 0) return;
    const now = this.ctx.currentTime;
    const gaps: Partial<Record<SfxName, number>> = { hit: 0.03, shoot: 0.035, kill: 0.04, credits: 0.05, telegraph: 0.15, zap: 0.05 };
    const key = name + (opts.type ?? '');
    const gap = gaps[name] ?? 0.02;
    if (now - (this.last.get(key) ?? -1) < gap) return;
    this.last.set(key, now);
    const p = (opts.pitch ?? 1) * (0.95 + Math.random() * 0.1);
    const v = opts.vol ?? 1;
    switch (name) {
      case 'shoot':
        switch (opts.type) {
          case 'plasma': this.tone({ wave: 'sawtooth', freq: 900 * p, to: 200, dur: 0.09, vol: 0.12 * v }); break;
          case 'emp': this.tone({ wave: 'square', freq: 1400 * p, to: 500, dur: 0.05, vol: 0.07 * v }); break;
          case 'thermal': this.tone({ wave: 'triangle', freq: 1300 * p, to: 300, dur: 0.1, vol: 0.18 * v }); break;
          case 'cryo': this.noise(0.08, 0.05 * v, 5000, 2000, 'highpass'); break;
          case 'nanites': this.tone({ wave: 'sine', freq: 1800 * p, to: 900, dur: 0.06, vol: 0.12 * v }); break;
          default:
            this.noise(0.08, 0.22 * v, 2500, 300);
            this.tone({ wave: 'square', freq: 180 * p, to: 60, dur: 0.08, vol: 0.12 * v });
        }
        break;
      case 'melee': this.noise(0.12, 0.18 * v, 6000, 800, 'bandpass'); break;
      case 'zap':
        this.tone({ wave: 'sawtooth', freq: 2000 * p, to: 300, dur: 0.12, vol: 0.1 * v });
        this.noise(0.1, 0.08 * v, 4000, 1000, 'highpass');
        break;
      case 'hit': this.tone({ wave: 'square', freq: 320 * p, to: 120, dur: 0.05, vol: 0.08 * v }); break;
      case 'crit':
        this.tone({ wave: 'square', freq: 1200 * p, to: 600, dur: 0.08, vol: 0.12 * v });
        this.tone({ wave: 'triangle', freq: 2400 * p, dur: 0.06, vol: 0.06 * v, delay: 0.02 });
        break;
      case 'kill':
        this.tone({ wave: 'square', freq: 600 * p, to: 80, dur: 0.18, vol: 0.12 * v });
        this.noise(0.15, 0.12 * v, 3000, 200);
        break;
      case 'explosion':
        this.noise(0.5, 0.5 * v, 1200, 60);
        this.tone({ wave: 'sine', freq: 120 * p, to: 30, dur: 0.45, vol: 0.4 * v });
        break;
      case 'dash':
        this.noise(0.16, 0.15 * v, 800, 4000, 'bandpass');
        this.tone({ wave: 'sine', freq: 300, to: 900, dur: 0.12, vol: 0.07 * v });
        break;
      case 'pickup':
        this.tone({ wave: 'triangle', freq: 660 * p, dur: 0.08, vol: 0.15 * v });
        this.tone({ wave: 'triangle', freq: 990 * p, dur: 0.12, vol: 0.15 * v, delay: 0.07 });
        break;
      case 'credits': this.tone({ wave: 'sine', freq: 1500 * p, to: 2200, dur: 0.06, vol: 0.06 * v }); break;
      case 'hurt':
        this.tone({ wave: 'sawtooth', freq: 220, to: 70, dur: 0.22, vol: 0.25 * v });
        this.noise(0.15, 0.2 * v, 1500, 200);
        break;
      case 'shieldBreak':
        this.tone({ wave: 'square', freq: 1600, to: 200, dur: 0.3, vol: 0.15 * v });
        this.noise(0.3, 0.12 * v, 6000, 500, 'highpass');
        break;
      case 'reload':
        this.tone({ wave: 'square', freq: 500, dur: 0.03, vol: 0.06 * v });
        this.tone({ wave: 'square', freq: 800, dur: 0.03, vol: 0.06 * v, delay: 0.08 });
        break;
      case 'skill':
        this.tone({ wave: 'sawtooth', freq: 200 * p, to: 1200, dur: 0.25, vol: 0.12 * v });
        this.tone({ wave: 'sine', freq: 400 * p, to: 2000, dur: 0.3, vol: 0.1 * v });
        break;
      case 'ui': this.tone({ wave: 'square', freq: 1000, dur: 0.03, vol: 0.05 * v }); break;
      case 'uiConfirm':
        this.tone({ wave: 'square', freq: 800, dur: 0.05, vol: 0.07 * v });
        this.tone({ wave: 'square', freq: 1200, dur: 0.08, vol: 0.07 * v, delay: 0.05 });
        break;
      case 'deny': this.tone({ wave: 'square', freq: 180, to: 120, dur: 0.15, vol: 0.12 * v }); break;
      case 'charge': this.tone({ wave: 'sine', freq: 200, to: 1400, dur: 0.9, vol: 0.06 * v, attack: 0.2 }); break;
      case 'telegraph': this.tone({ wave: 'sine', freq: 1800, dur: 0.12, vol: 0.05 * v }); break;
      case 'door':
        this.tone({ wave: 'sawtooth', freq: 90, to: 50, dur: 0.35, vol: 0.18 * v });
        this.noise(0.3, 0.1 * v, 600, 100);
        break;
      case 'levelup':
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ wave: 'triangle', freq: f, dur: 0.14, vol: 0.12 * v, delay: i * 0.07 }));
        break;
      case 'bossRoar':
        this.tone({ wave: 'sawtooth', freq: 70, to: 40, dur: 1.2, vol: 0.35 * v, attack: 0.1 });
        this.tone({ wave: 'square', freq: 105, to: 52, dur: 1.2, vol: 0.2 * v, attack: 0.1 });
        this.noise(1, 0.2 * v, 400, 80);
        break;
      case 'glitch':
        for (let i = 0; i < 6; i++) this.tone({ wave: 'square', freq: 200 + Math.random() * 2000, dur: 0.04, vol: 0.07 * v, delay: i * 0.035 });
        break;
      case 'freeze': this.noise(0.4, 0.12 * v, 8000, 2000, 'highpass'); break;
      case 'heal':
        this.tone({ wave: 'sine', freq: 500, to: 1000, dur: 0.3, vol: 0.12 * v });
        break;
      case 'death':
        this.tone({ wave: 'sawtooth', freq: 400, to: 30, dur: 1.4, vol: 0.3 * v });
        for (let i = 0; i < 10; i++) this.tone({ wave: 'square', freq: 100 + Math.random() * 1500, dur: 0.05, vol: 0.06 * v, delay: i * 0.08 });
        break;
    }
  }
}

export type Sfx = SfxEngine;
export const sfx = new SfxEngine();
