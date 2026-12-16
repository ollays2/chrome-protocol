import { describe, expect, it } from 'vitest';
import {
  createMeta, upgradeCostAt, totalUpgradeCost, gainFraction, cumulativeFraction, metaUpgradeModifiers, buyUpgrade,
  buyUnlock, isUnlocked, coresForRun, applyRunEnd, buyUtility,
} from '../src/core/meta/meta';
import { META_UPGRADES } from '../src/data/metaUpgrades';
import { MemoryStore, loadMeta, saveMeta, migrateMeta, exportSave, importSave, saveRun, loadRun, META_KEY } from '../src/core/save/save';
import { createRunFromMeta, computeRunPlayerStats } from '../src/core/run/runSetup';
import { addImplant, activeSynergies, countTags, implantModifiers, rollImplantChoices, implantPool } from '../src/core/implants/implants';
import { generateSectorMap, isMapConnected, availableNodes, MAP_ROWS } from '../src/core/map/sectorMap';
import { Rng } from '../src/core/rng';

const hp = META_UPGRADES.find((u) => u.id === 'hp')!;

describe('coûts des améliorations méta', () => {
  it('coût = base × croissance^(n−1)', () => {
    expect(upgradeCostAt(hp, 1)).toBe(8);
    expect(upgradeCostAt(hp, 2)).toBe(11);
    expect(upgradeCostAt(hp, 3)).toBe(16);
    expect(totalUpgradeCost(hp, 3)).toBe(35);
  });

  it('rendements décroissants : chaque niveau rapporte moins que le précédent', () => {
    for (let n = 2; n <= hp.levels; n++) expect(gainFraction(hp, n)).toBeLessThan(gainFraction(hp, n - 1));
  });

  it('la somme des gains vaut exactement le total au niveau max', () => {
    let s = 0;
    for (let n = 1; n <= hp.levels; n++) s += gainFraction(hp, n);
    expect(s).toBeCloseTo(1);
    expect(cumulativeFraction(hp, hp.levels)).toBeCloseTo(1);
    expect(cumulativeFraction(hp, 0)).toBe(0);
  });

  it('achat : débit des Noyaux, refus si insuffisant ou au max', () => {
    const m = createMeta();
    m.cores = 20;
    expect(buyUpgrade(m, 'hp')).toBe('ok');
    expect(m.cores).toBe(12);
    expect(buyUpgrade(m, 'hp')).toBe('ok');
    expect(m.cores).toBe(1);
    expect(buyUpgrade(m, 'hp')).toBe('cost');
    m.upgrades.hp = hp.levels;
    m.cores = 9999;
    expect(buyUpgrade(m, 'hp')).toBe('max');
  });

  it('les améliorations modifient les stats de départ', () => {
    const m = createMeta();
    m.upgrades.hp = hp.levels;
    const mods = metaUpgradeModifiers(m);
    expect(mods.find((x) => x.stat === 'maxHp')!.add).toBeCloseTo(100);
    const run = createRunFromMeta(m, 'SEED');
    expect(computeRunPlayerStats(m, run).maxHp).toBeCloseTo(200 * 1);
  });

  it('déblocages et utilitaires', () => {
    const m = createMeta();
    expect(isUnlocked(m, 'weapon:laser_pistol')).toBe(true);
    expect(isUnlocked(m, 'weapon:railgun')).toBe(false);
    m.cores = 100;
    expect(buyUnlock(m, 'weapon:railgun')).toBe('ok');
    expect(isUnlocked(m, 'weapon:railgun')).toBe(true);
    expect(m.cores).toBe(60);
    expect(buyUtility(m, 'implant_reroll')).toBe('ok');
    expect(createRunFromMeta(m, 'X').implantRerolls).toBe(1);
  });

  it('Noyaux de fin de run : ×1,5 en victoire, +15 % par niveau d\'alerte', () => {
    expect(coresForRun(100, false, 0)).toBe(100);
    expect(coresForRun(100, true, 0)).toBe(150);
    expect(coresForRun(100, true, 2)).toBe(195);
  });

  it('fin de run : Noyaux conservés même en cas de mort', () => {
    const m = createMeta();
    const run = createRunFromMeta(m, 'R');
    run.cores = 25;
    run.stats.kills = 40;
    const sum = applyRunEnd(m, run, false, 'plasma_rifle');
    expect(m.cores).toBe(25);
    expect(sum.cores).toBe(25);
    expect(m.stats.deaths).toBe(1);
    expect(m.stats.totalKills).toBe(40);
  });
});

describe('sauvegarde et migration', () => {
  it('aller-retour localStorage', () => {
    const store = new MemoryStore();
    const m = createMeta();
    m.cores = 42;
    m.upgrades.damage = 3;
    saveMeta(store, m);
    expect(loadMeta(store)).toEqual(m);
  });

  it('migration v1 → v2 (noyaux → cores)', () => {
    const v1 = { version: 1, noyaux: 77, upgrades: { hp: 2 }, unlocks: [] };
    const m = migrateMeta(v1);
    expect(m.version).toBe(2);
    expect(m.cores).toBe(77);
    expect(m.upgrades.hp).toBe(2);
    expect(m.utilities).toEqual({});
    expect((m as unknown as Record<string, unknown>).noyaux).toBeUndefined();
  });

  it('une sauvegarde v1 stockée est migrée au chargement', () => {
    const store = new MemoryStore();
    store.setItem(META_KEY, JSON.stringify({ version: 1, noyaux: 5 }));
    expect(loadMeta(store).cores).toBe(5);
  });

  it('une sauvegarde corrompue donne une méta vierge', () => {
    const store = new MemoryStore();
    store.setItem(META_KEY, '{pas du json');
    expect(loadMeta(store).cores).toBe(0);
  });

  it('refuse une version future', () => {
    expect(() => migrateMeta({ version: 99 })).toThrow();
  });

  it('export / import base64 avec somme de contrôle', () => {
    const m = createMeta();
    m.cores = 123;
    const run = createRunFromMeta(m, 'EXPORT');
    const code = exportSave(m, run);
    const back = importSave(code);
    expect(back.meta.cores).toBe(123);
    expect(back.run!.seed).toBe('EXPORT');
    const broken = code.slice(0, -6) + 'AAAAAA';
    expect(() => importSave(broken)).toThrow();
    expect(() => importSave('nimporte quoi')).toThrow();
  });

  it('sauvegarde de la run en cours', () => {
    const store = new MemoryStore();
    const run = createRunFromMeta(createMeta(), 'RUN');
    saveRun(store, run);
    expect(loadRun(store)!.seed).toBe('RUN');
    saveRun(store, null);
    expect(loadRun(store)).toBeNull();
  });
});

describe('implants et synergies', () => {
  it('doublon → Mk II puis Mk III, emplacements limités', () => {
    const list: { id: string; level: number }[] = [];
    expect(addImplant(list, 2, 'ion_capacitor')).toBe('added');
    expect(addImplant(list, 2, 'ion_capacitor')).toBe('upgraded');
    expect(addImplant(list, 2, 'ion_capacitor')).toBe('upgraded');
    expect(addImplant(list, 2, 'ion_capacitor')).toBe('maxed');
    expect(addImplant(list, 2, 'rootkit')).toBe('added');
    expect(addImplant(list, 2, 'servomotors')).toBe('full');
  });

  it('3 tags identiques activent la synergie', () => {
    const list = [{ id: 'ion_capacitor', level: 1 }, { id: 'pocket_jammer', level: 1 }];
    expect(countTags(list).emp).toBe(2);
    expect(activeSynergies(list)).toEqual([]);
    list.push({ id: 'circuit_breaker', level: 1 });
    expect(activeSynergies(list)).toContain('emp');
    const emp = implantModifiers(list).filter((m) => m.stat === 'typeDamage.emp').reduce((s, m) => s + (m.add ?? 0), 0);
    expect(emp).toBeCloseTo(0.2 + 0.15 + 0.15 + 0.25);
  });

  it('le niveau Mk augmente l\'effet de 50 %', () => {
    const m1 = implantModifiers([{ id: 'dermal_plates', level: 1 }])[0].add!;
    const m3 = implantModifiers([{ id: 'dermal_plates', level: 3 }])[0].add!;
    expect(m3).toBeCloseTo(m1 * 2);
  });

  it('propose 3 implants distincts, reproductibles', () => {
    const pool = implantPool([]);
    const a = rollImplantChoices(new Rng('imp'), pool, []);
    const b = rollImplantChoices(new Rng('imp'), pool, []);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(3);
    expect(pool).not.toContain('cryo_pump');
    expect(implantPool(['cryo'])).toContain('cryo_pump');
  });
});

describe('carte de secteur', () => {
  it('connexe, reproductible, boss au sommet', () => {
    for (let i = 0; i < 200; i++) {
      const m = generateSectorMap(1 + (i % 4), new Rng('map' + i));
      expect(isMapConnected(m)).toBe(true);
      expect(m.nodes.filter((n) => n.type === 'boss').length).toBe(1);
      expect(m.nodes.filter((n) => n.row === 0).every((n) => n.type === 'combat')).toBe(true);
      expect(m.nodes.filter((n) => n.row === 1).some((n) => n.type === 'elite')).toBe(false);
      expect(m.nodes.filter((n) => n.row === MAP_ROWS - 1).every((n) => n.type === 'shop' || n.type === 'workshop')).toBe(true);
    }
    expect(generateSectorMap(2, new Rng('X'))).toEqual(generateSectorMap(2, new Rng('X')));
  });

  it('les nœuds disponibles suivent les liens', () => {
    const m = generateSectorMap(1, new Rng('nav'));
    const first = availableNodes(m, null);
    expect(first.every((n) => n.row === 0)).toBe(true);
    const next = availableNodes(m, first[0].id);
    expect(next.every((n) => n.row === 1)).toBe(true);
  });
});
