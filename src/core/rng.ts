// Générateur pseudo-aléatoire avec seed (sfc32), sérialisable et dérivable en sous-flux.
// Chaque domaine (carte, loot, implants…) a son propre flux : un tirage de combat
// ne décale jamais le loot, ce qui garantit la reproductibilité d'une seed.

/** Hash 32 bits (cyrb53 réduit) d'une chaîne : sert à dériver des seeds. */
export function hashString(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

export type RngState = [number, number, number, number];

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(seed: string | number | RngState) {
    if (Array.isArray(seed)) {
      [this.a, this.b, this.c, this.d] = seed;
      return;
    }
    const s = String(seed);
    this.a = hashString(s, 1);
    this.b = hashString(s, 2);
    this.c = hashString(s, 3);
    this.d = hashString(s, 4);
    // Chauffe : on jette les premiers tirages
    for (let i = 0; i < 12; i++) this.nextU32();
  }

  private nextU32(): number {
    this.a >>>= 0; this.b >>>= 0; this.c >>>= 0; this.d >>>= 0;
    const t = (this.a + this.b) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.d = (this.d + 1) | 0;
    const r = (t + this.d) | 0;
    this.c = (this.c + r) | 0;
    return r >>> 0;
  }

  /** Flottant dans [0 ; 1[. */
  next(): number {
    return this.nextU32() / 4294967296;
  }

  /** Flottant dans [min ; max[. */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Entier dans [min ; max] (bornes incluses). */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick sur une liste vide');
    return items[Math.floor(this.next() * items.length)];
  }

  /** Tirage pondéré : renvoie l'index choisi. */
  weightedIndex(weights: readonly number[]): number {
    const total = weights.reduce((s, w) => s + Math.max(0, w), 0);
    if (total <= 0) return 0;
    let roll = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      roll -= Math.max(0, weights[i]);
      if (roll < 0) return i;
    }
    return weights.length - 1;
  }

  weighted<T>(items: readonly T[], weightOf: (item: T) => number): T {
    return items[this.weightedIndex(items.map(weightOf))];
  }

  /** Mélange de Fisher-Yates (renvoie une copie). */
  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** k éléments distincts. */
  sample<T>(items: readonly T[], k: number): T[] {
    return this.shuffle(items).slice(0, k);
  }

  getState(): RngState {
    return [this.a >>> 0, this.b >>> 0, this.c >>> 0, this.d >>> 0];
  }
}

/** Crée un flux déterministe à partir de la seed maître et d'un chemin (ex. "loot", 2, "n5"). */
export function deriveRng(masterSeed: string, ...path: (string | number)[]): Rng {
  return new Rng(`${masterSeed}|${path.join('|')}`);
}

/** Seed lisible de 8 caractères. */
export function randomSeed(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/** Seed du « défi du jour » (même seed pour tout le monde à une date donnée). */
export function dailySeed(date = new Date()): string {
  const d = date.toISOString().slice(0, 10);
  return 'DAILY-' + d;
}
