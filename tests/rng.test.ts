import { describe, expect, it } from 'vitest';
import { Rng, deriveRng, hashString } from '../src/core/rng';
import { generateRoom } from '../src/core/map/roomGen';
import { generateWaves } from '../src/core/map/waves';
import { SECTORS } from '../src/data/sectors';
import { ROOM_TEMPLATES } from '../src/data/roomTemplates';

describe('RNG avec seed', () => {
  it('même seed → même suite', () => {
    const a = new Rng('NEO-KYOTO');
    const b = new Rng('NEO-KYOTO');
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('seeds différentes → suites différentes', () => {
    const a = new Rng('A');
    const b = new Rng('B');
    const sa = Array.from({ length: 10 }, () => a.next());
    const sb = Array.from({ length: 10 }, () => b.next());
    expect(sa).not.toEqual(sb);
  });

  it("l'état est sérialisable et reprend à l'identique", () => {
    const a = new Rng('SAVE');
    for (let i = 0; i < 17; i++) a.next();
    const copy = new Rng(a.getState());
    for (let i = 0; i < 50; i++) expect(copy.next()).toBe(a.next());
  });

  it('les sous-flux sont indépendants', () => {
    const loot1 = deriveRng('SEED', 'loot', 1);
    const map = deriveRng('SEED', 'map', 1);
    // Consommer le flux carte ne change pas le flux loot
    for (let i = 0; i < 1000; i++) map.next();
    const loot2 = deriveRng('SEED', 'loot', 1);
    expect(loot1.next()).toBe(loot2.next());
  });

  it('distribution uniforme raisonnable et entiers bornés', () => {
    const r = new Rng(42);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 20000; i++) buckets[Math.floor(r.next() * 10)]++;
    for (const b of buckets) expect(b).toBeGreaterThan(1700);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(3, 7);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(7);
    }
  });

  it('hashString est stable', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });
});

describe('génération reproductible', () => {
  it('même seed → même salle et mêmes vagues', () => {
    const a = generateRoom('combat', new Rng('ROOM'));
    const b = generateRoom('combat', new Rng('ROOM'));
    expect(a).toEqual(b);
    const wa = generateWaves(SECTORS[1], new Rng('W'), { elite: true });
    const wb = generateWaves(SECTORS[1], new Rng('W'), { elite: true });
    expect(wa).toEqual(wb);
    expect(wa[wa.length - 1].some((s) => s.elite && s.elite.length > 0)).toBe(true);
  });

  it('les modèles de salles sont bien formés', () => {
    for (const t of ROOM_TEMPLATES) {
      expect(t.rows.length, t.id).toBe(20);
      for (const row of t.rows) expect(row.length, `${t.id}: "${row}"`).toBe(30);
      expect(t.rows.join('').includes('P'), t.id).toBe(true);
      expect(t.rows.join('').includes('S'), t.id).toBe(true);
    }
  });
});
