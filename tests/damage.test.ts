import { describe, expect, it } from 'vitest';
import { armorFactor, computeHit, computePlayerDamageTaken, rawDamage, clampResistance } from '../src/core/combat/damage';
import { applyStatus, createStatusState, speedMultiplier, tickStatus, STATUS_RULES } from '../src/core/combat/status';
import { BASE_PLAYER_STATS, computeStats, armorReduction, luckFactor } from '../src/core/stats/stats';

describe('formule de dégâts', () => {
  it('applique niveau, bonus additifs et multiplicateurs', () => {
    // 10 × (1 + 0,08×5) × (1 + 0,5) × 2 = 42
    expect(rawDamage({ baseDamage: 10, type: 'kinetic', upgradeLevel: 5, damagePct: 0.5, multipliers: [2] })).toBeCloseTo(42);
  });

  it('applique le critique selon le tirage', () => {
    const base = { baseDamage: 100, type: 'kinetic' as const, critChance: 0.3, critDamage: 2 };
    expect(computeHit({ ...base, critRoll: 0.29 }).isCrit).toBe(true);
    expect(computeHit({ ...base, critRoll: 0.31 }).isCrit).toBe(false);
    expect(computeHit({ ...base, critRoll: 0.1 }).hpDamage).toBe(200);
    expect(computeHit({ ...base, critRoll: 0.9 }).hpDamage).toBe(100);
  });

  it('plafonne la chance de critique à 100 %', () => {
    expect(computeHit({ baseDamage: 10, type: 'kinetic', critChance: 5, critRoll: 0.999 }).isCrit).toBe(true);
  });

  it('applique résistances et faiblesses', () => {
    const weak = computeHit({ baseDamage: 100, type: 'emp' }, { resistances: { emp: -0.75 } });
    const resist = computeHit({ baseDamage: 100, type: 'kinetic' }, { resistances: { kinetic: 0.4 } });
    expect(weak.hpDamage).toBe(175);
    expect(weak.effectiveness).toBe('weak');
    expect(resist.hpDamage).toBe(60);
    expect(resist.effectiveness).toBe('resist');
  });

  it('borne les résistances à [-1 ; 0,9]', () => {
    expect(clampResistance(-3)).toBe(-1);
    expect(clampResistance(2)).toBe(0.9);
    expect(computeHit({ baseDamage: 100, type: 'plasma' }, { resistances: { plasma: 5 } }).hpDamage).toBe(10);
  });

  it("réduit les dégâts avec l'armure à rendement décroissant", () => {
    expect(armorFactor(0)).toBe(1);
    expect(armorFactor(100)).toBe(0.5);
    expect(armorFactor(300)).toBe(0.25);
    expect(computeHit({ baseDamage: 100, type: 'kinetic' }, { armor: 100 }).hpDamage).toBe(50);
    // Chaque tranche de 100 d'armure apporte moins que la précédente
    const gain1 = armorFactor(0) - armorFactor(100);
    const gain2 = armorFactor(100) - armorFactor(200);
    expect(gain2).toBeLessThan(gain1);
  });

  it("l'ordre est : critique, puis résistance, puis armure", () => {
    // 100 × 2 (crit) × 1,5 (faiblesse) × 100/150 (armure 50) = 200
    const r = computeHit({ baseDamage: 100, type: 'plasma', critChance: 1, critDamage: 2, critRoll: 0 }, { resistances: { plasma: -0.5 }, armor: 50 });
    expect(r.hpDamage).toBe(200);
  });

  it('inflige toujours au moins 1 point', () => {
    expect(computeHit({ baseDamage: 0.1, type: 'kinetic' }, { armor: 1000 }).total).toBe(1);
  });

  it("le bouclier absorbe avant l'armure et l'EMP le détruit 2,5× plus vite", () => {
    const k = computeHit({ baseDamage: 40, type: 'kinetic' }, { shield: 50, armor: 100 });
    expect(k.shieldDamage).toBe(40);
    expect(k.hpDamage).toBe(0);
    const e = computeHit({ baseDamage: 40, type: 'emp' }, { shield: 50, armor: 0 });
    // 40 × 2,5 = 100 → 50 sur le bouclier, reste 50/2,5 = 20 en PV
    expect(e.shieldDamage).toBe(50);
    expect(e.hpDamage).toBe(20);
  });

  it('dégâts subis par le joueur : bouclier puis armure', () => {
    expect(computePlayerDamageTaken(30, 0, 50)).toEqual({ shieldDamage: 30, hpDamage: 0 });
    expect(computePlayerDamageTaken(80, 100, 50)).toEqual({ shieldDamage: 50, hpDamage: 15 });
  });
});

describe('statistiques', () => {
  it('additionne les bonus puis applique les multiplicateurs', () => {
    const s = computeStats(BASE_PLAYER_STATS, [
      { stat: 'maxHp', add: 20 },
      { stat: 'maxHp', mult: 1.5 },
      { stat: 'typeDamage.emp', add: 0.25 },
    ]);
    expect(s.maxHp).toBe(180);
    expect(s.typeDamagePct.emp).toBe(0.25);
    expect(BASE_PLAYER_STATS.typeDamagePct.emp).toBeUndefined();
  });

  it('borne la chance de critique', () => {
    expect(computeStats(BASE_PLAYER_STATS, [{ stat: 'critChance', add: 3 }]).critChance).toBe(1);
  });

  it('armure et chance ont des rendements décroissants', () => {
    expect(armorReduction(100)).toBe(0.5);
    expect(luckFactor(0)).toBe(0);
    expect(luckFactor(100)).toBe(0.5);
    expect(luckFactor(1e9)).toBeLessThan(1);
  });
});

describe('effets de statut', () => {
  it('la brûlure inflige 30 % du coup sur 3 s, 3 piles max', () => {
    const s = createStatusState();
    for (let i = 0; i < 5; i++) applyStatus(s, 'thermal', 100);
    expect(s.burns.length).toBe(STATUS_RULES.burn.maxStacks);
    let total = 0;
    for (let t = 0; t < 40; t++) total += tickStatus(s, 0.1).damage.thermal ?? 0;
    expect(total).toBe(90);
  });

  it('le froid ralentit puis gèle à 5 charges, puis immunité', () => {
    const s = createStatusState();
    for (let i = 0; i < 4; i++) expect(applyStatus(s, 'cryo', 10)).toBeNull();
    expect(speedMultiplier(s)).toBeCloseTo(1 - 4 * 0.08);
    expect(applyStatus(s, 'cryo', 10)).toBe('frozen');
    expect(speedMultiplier(s)).toBe(0);
    tickStatus(s, 2);
    expect(s.frozen).toBe(0);
    for (let i = 0; i < 5; i++) applyStatus(s, 'cryo', 10);
    expect(s.frozen).toBe(0); // immunité
  });

  it('les boss ne gèlent pas et leur ralentissement est plafonné', () => {
    const s = createStatusState();
    for (let i = 0; i < 10; i++) applyStatus(s, 'cryo', 10, { isBoss: true });
    expect(s.frozen).toBe(0);
    expect(speedMultiplier(s, true)).toBeCloseTo(0.75);
  });

  it('les nanites se propagent toutes les secondes', () => {
    const s = createStatusState();
    applyStatus(s, 'nanites', 100);
    const r1 = tickStatus(s, 0.5);
    expect(r1.spread).toBe(false);
    const r2 = tickStatus(s, 0.6);
    expect(r2.spread).toBe(true);
    expect(r2.naniteDps).toBeCloseTo(10);
  });

  it("l'EMP étourdit les robots mais pas les organiques", () => {
    const robot = createStatusState();
    expect(applyStatus(robot, 'emp', 10, { isRobot: true })).toBe('stunned');
    const org = createStatusState();
    expect(applyStatus(org, 'emp', 10, { isRobot: false })).toBeNull();
  });
});
