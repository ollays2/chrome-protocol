import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { rarityProbabilities, rollRarity, rollWeapon, rollArmor, rollAffixes, rerollAffix, eligibleAffixes, rarityIndex } from '../src/core/loot/loot';
import { RARITIES } from '../src/core/types';
import { RARITY_DEFS } from '../src/data/rarities';
import { AFFIXES_BY_ID } from '../src/data/affixes';
import { WEAPONS } from '../src/data/weapons';
import { computeWeaponStats } from '../src/core/loot/weaponStats';
import { compareWeapons } from '../src/core/loot/describe';
import { makeWeaponItem } from '../src/core/loot/items';
import { upgradeCost, scrapValue, rerollCost, generateShopStock } from '../src/core/economy/economy';

const ctx = { luck: 0, sector: 1, weaponPool: WEAPONS.map((w) => w.id) };

describe('rareté selon la chance', () => {
  it('les probabilités somment à 1', () => {
    for (const luck of [0, 50, 200, 10000]) {
      const p = rarityProbabilities(luck);
      expect(RARITIES.reduce((s, r) => s + p[r], 0)).toBeCloseTo(1);
    }
  });

  it('la chance augmente les raretés hautes et réduit Standard', () => {
    const p0 = rarityProbabilities(0);
    const p100 = rarityProbabilities(100);
    expect(p100.standard).toBeLessThan(p0.standard);
    expect(p100.epic).toBeGreaterThan(p0.epic);
    expect(p100.legendary).toBeGreaterThan(p0.legendary);
    expect(p100.prototype).toBeGreaterThan(p0.prototype);
  });

  it('rendement décroissant : la chance infinie ne fait pas disparaître Standard', () => {
    const pInf = rarityProbabilities(1e9);
    expect(pInf.standard).toBeGreaterThan(0.1);
    expect(pInf.prototype).toBeLessThan(0.05);
  });

  it('les tirages suivent les probabilités (100 000 tirages)', () => {
    const rng = new Rng('rarity');
    const counts: Record<string, number> = {};
    const N = 100000;
    for (let i = 0; i < N; i++) {
      const r = rollRarity(rng, 0);
      counts[r] = (counts[r] ?? 0) + 1;
    }
    const p = rarityProbabilities(0);
    for (const r of RARITIES) expect(counts[r] / N).toBeCloseTo(p[r], 2);
  });

  it('respecte la rareté minimale', () => {
    const rng = new Rng('min');
    for (let i = 0; i < 2000; i++) expect(rarityIndex(rollRarity(rng, 0, 'rare'))).toBeGreaterThanOrEqual(rarityIndex('rare'));
  });
});

describe('génération d\'affixes', () => {
  it('le nombre d\'affixes dépend de la rareté', () => {
    const rng = new Rng('aff');
    for (const r of RARITIES) {
      for (let i = 0; i < 30; i++) {
        const w = rollWeapon(rng, ctx, undefined, r);
        expect(w.affixes.length).toBe(RARITY_DEFS[r].affixCount);
      }
    }
  });

  it('jamais deux fois le même affixe, valeurs dans les bornes', () => {
    const rng = new Rng('aff2');
    for (let i = 0; i < 500; i++) {
      const w = rollWeapon(rng, ctx, undefined, 'epic');
      const ids = w.affixes.map((a) => a.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const a of w.affixes) {
        const d = AFFIXES_BY_ID[a.id];
        expect(d.kind).toBe('weapon');
        expect(a.value).toBeGreaterThanOrEqual(d.min - 1e-9);
        expect(a.value).toBeLessThanOrEqual(d.max + 1e-9);
      }
    }
  });

  it('respecte les exclusions de comportement et la rareté minimale', () => {
    const melee = eligibleAffixes('weapon', 'legendary', 'melee').map((a) => a.id);
    expect(melee).not.toContain('ricochet');
    expect(eligibleAffixes('weapon', 'advanced').map((a) => a.id)).not.toContain('multishot');
    expect(eligibleAffixes('weapon', 'rare').map((a) => a.id)).toContain('multishot');
  });

  it('les raretés hautes tirent des valeurs plus fortes en moyenne', () => {
    const avg = (r: (typeof RARITIES)[number]) => {
      const rng = new Rng('avg' + r);
      let s = 0;
      for (let i = 0; i < 400; i++) s += rollAffixes(rng, 'weapon', r, 1).map((a) => (a.value - AFFIXES_BY_ID[a.id].min) / (AFFIXES_BY_ID[a.id].max - AFFIXES_BY_ID[a.id].min || 1))[0];
      return s / 400;
    };
    expect(avg('legendary')).toBeGreaterThan(avg('advanced'));
  });

  it('légendaires et prototypes reçoivent un effet unique', () => {
    const rng = new Rng('special');
    expect(rollWeapon(rng, ctx, 'railgun', 'legendary').special).toBe('overcharge');
    expect(rollWeapon(rng, ctx, undefined, 'prototype').special).toBeTruthy();
    expect(rollWeapon(rng, ctx, undefined, 'epic').special).toBeUndefined();
  });

  it('la relance remplace un affixe sans créer de doublon', () => {
    const rng = new Rng('reroll');
    const w = rollWeapon(rng, ctx, 'plasma_rifle', 'epic');
    const r = rerollAffix(w, 0, rng);
    expect(r.rerolls).toBe(1);
    expect(r.affixes.length).toBe(w.affixes.length);
    expect(new Set(r.affixes.map((a) => a.id)).size).toBe(r.affixes.length);
    expect(r.affixes.slice(1)).toEqual(w.affixes.slice(1));
  });

  it('armures : affixe implicite + affixes d\'armure', () => {
    const rng = new Rng('armor');
    const a = rollArmor(rng, { ...ctx, sector: 3 }, 'light_exo', 'rare');
    expect(a.affixes[0].id).toBe('a_speed');
    expect(a.affixes.length).toBe(1 + RARITY_DEFS.rare.affixCount);
    expect(a.armor).toBeGreaterThan(6);
  });
});

describe('statistiques d\'armes et comparaison', () => {
  it('rareté, niveau et tier augmentent les dégâts', () => {
    const def = WEAPONS[0];
    const base = computeWeaponStats(def, makeWeaponItem(def.id));
    const better = computeWeaponStats(def, { ...makeWeaponItem(def.id, 'epic'), level: 3, tier: 2 });
    expect(better.damage).toBeCloseTo(def.damage * 1.35 * 1.24 * 1.15);
    expect(better.damage).toBeGreaterThan(base.damage);
  });

  it('la comparaison signale ce qui est meilleur ou pire', () => {
    const a = { ...makeWeaponItem('laser_pistol', 'epic'), level: 2 };
    const b = makeWeaponItem('laser_pistol');
    const rows = compareWeapons(a, b);
    expect(rows.find((r) => r.label === 'Dégâts')!.delta).toBe(1);
    expect(compareWeapons(b, a).find((r) => r.label === 'Dégâts')!.delta).toBe(-1);
  });
});

describe('économie', () => {
  it('coûts d\'amélioration croissants', () => {
    expect(upgradeCost(1)).toBe(11);
    for (let l = 2; l <= 10; l++) expect(upgradeCost(l)).toBeGreaterThan(upgradeCost(l - 1));
  });

  it('le recyclage rend une partie de l\'investissement', () => {
    const w = { ...makeWeaponItem('railgun', 'rare'), level: 3 };
    expect(scrapValue(w)).toBeGreaterThan(RARITY_DEFS.rare.scrapValue);
    expect(rerollCost({ ...w, rerolls: 2 })).toBe(45);
  });

  it('stock du marchand reproductible', () => {
    const a = generateShopStock(new Rng('shop'), ctx);
    const b = generateShopStock(new Rng('shop'), ctx);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(6);
  });
});
