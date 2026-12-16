// Cohérence des données de contenu (boss, secteurs, événements) et création de run.
import { describe, expect, it } from 'vitest';
import { SECTORS } from '../src/data/sectors';
import { BOSSES, BOSSES_BY_ID } from '../src/data/bosses';
import { EVENTS } from '../src/data/events';
import { ENEMIES, getEnemy } from '../src/data/enemies';
import { IMPLANTS_BY_ID } from '../src/data/implants';
import { PROTOCOLS } from '../src/data/metaUpgrades';
import { WEAPONS_BY_ID } from '../src/data/weapons';
import { createMeta } from '../src/core/meta/meta';
import { createRunFromMeta } from '../src/core/run/runSetup';
import { getNode } from '../src/core/map/sectorMap';
import type { SectorMap } from '../src/core/map/sectorMap';

describe('contenu', () => {
  it('chaque secteur a un boss défini, avec des phases décroissantes', () => {
    expect(BOSSES).toHaveLength(4);
    for (const s of SECTORS) {
      const b = BOSSES_BY_ID[s.bossId];
      expect(b, s.bossId).toBeDefined();
      expect(b.sector).toBe(s.index);
      const th = b.phaseThresholds;
      for (let i = 1; i < th.length; i++) expect(th[i]).toBeLessThan(th[i - 1]);
      expect(getEnemy(b.id).name).toBe(b.name);
    }
  });

  it('les ennemis des secteurs existent', () => {
    for (const s of SECTORS) for (const id of Object.keys(s.enemyWeights)) expect(ENEMIES.some((e) => e.id === id), id).toBe(true);
  });

  it('les événements ont au moins deux choix et des résultats valides', () => {
    for (const ev of EVENTS) {
      expect(ev.choices.length).toBeGreaterThanOrEqual(2);
      for (const c of ev.choices) {
        if (c.chance !== undefined) {
          expect(c.chance).toBeGreaterThan(0);
          expect(c.chance).toBeLessThan(1);
          expect(c.fail).toBeDefined();
        }
        if (c.costCredits) expect(c.success.credits).toBe(-c.costCredits);
      }
    }
  });

  it('les protocoles référencent des armes et implants existants', () => {
    for (const p of PROTOCOLS) {
      expect(WEAPONS_BY_ID[p.primary]).toBeDefined();
      if (p.secondary) expect(WEAPONS_BY_ID[p.secondary]).toBeDefined();
      if (p.startImplant) expect(IMPLANTS_BY_ID[p.startImplant]).toBeDefined();
    }
  });
});

describe('création de run', () => {
  it('applique la compétence de départ choisie si elle est débloquée', () => {
    const meta = createMeta();
    meta.selectedSkill = 'cloak';
    expect(createRunFromMeta(meta, 'S').skill).toBe('shockwave'); // verrouillée : celle du protocole
    meta.unlocks.push('skill:cloak');
    expect(createRunFromMeta(meta, 'S').skill).toBe('cloak');
  });

  it('commence au secteur 1 avec une carte dont le boss est le dernier nœud', () => {
    const run = createRunFromMeta(createMeta(), 'MAPSEED');
    const map = run.map as SectorMap;
    expect(run.sector).toBe(1);
    expect(run.currentNode).toBeNull();
    const boss = map.nodes.find((n) => n.type === 'boss')!;
    expect(getNode(map, boss.id)).toBe(boss);
    expect(run.hp).toBeGreaterThan(0);
  });

  it('la même seed produit la même run', () => {
    const a = createRunFromMeta(createMeta(), 'SAME');
    const b = createRunFromMeta(createMeta(), 'SAME');
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
