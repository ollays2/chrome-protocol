// Textes d'objets et comparaison (vert = mieux, rouge = moins bien).
import type { Item, WeaponItem, ArmorItem } from './items';
import { WEAPONS_BY_ID } from '../../data/weapons';
import { ARMORS_BY_ID } from '../../data/armors';
import { RARITY_DEFS } from '../../data/rarities';
import { AFFIXES_BY_ID, formatAffix } from '../../data/affixes';
import { SPECIALS_BY_ID } from '../../data/specials';
import { computeWeaponStats, theoreticalDps } from './weaponStats';
import { armorModifiers } from '../run/playerStats';

export function itemName(item: Item): string {
  const base = item.kind === 'weapon' ? WEAPONS_BY_ID[item.defId]?.name : ARMORS_BY_ID[item.defId]?.name;
  const lvl = item.level > 0 ? ` +${item.level}` : '';
  if (item.rarity === 'prototype') return `PROTO-${base}${lvl}`;
  if (item.rarity === 'legendary' && item.special) return `${base} « ${SPECIALS_BY_ID[item.special]?.name} »${lvl}`;
  return `${base}${lvl}`;
}

export function itemLines(item: Item): string[] {
  const lines: string[] = [`${RARITY_DEFS[item.rarity].name} · Secteur ${item.tier}`];
  for (const a of item.affixes) {
    const def = AFFIXES_BY_ID[a.id];
    if (def) lines.push('• ' + formatAffix(def, a.value));
  }
  if (item.special) {
    const sp = SPECIALS_BY_ID[item.special];
    if (sp) lines.push(`★ ${sp.name} : ${sp.description}`);
  }
  return lines;
}

export interface CompareRow {
  label: string;
  value: string;
  /** Valeur de l'objet équipé (pour comparaison), ou null. */
  other: string | null;
  /** 1 = mieux, -1 = moins bien, 0 = égal/non comparable. */
  delta: number;
}

function row(label: string, v: number, o: number | null, fmt: (n: number) => string, higherIsBetter = true): CompareRow {
  let delta = 0;
  if (o !== null && Math.abs(v - o) > 1e-6) delta = (v > o) === higherIsBetter ? 1 : -1;
  return { label, value: fmt(v), other: o === null ? null : fmt(o), delta };
}

const f0 = (n: number) => String(Math.round(n));
const f1 = (n: number) => n.toFixed(1).replace('.', ',');
const pct = (n: number) => `${Math.round(n * 100)} %`;

export function compareWeapons(item: WeaponItem, other: WeaponItem | null): CompareRow[] {
  const s = computeWeaponStats(WEAPONS_BY_ID[item.defId], item);
  const o = other ? computeWeaponStats(WEAPONS_BY_ID[other.defId], other) : null;
  const rows = [
    row('DPS théorique', theoreticalDps(s), o ? theoreticalDps(o) : null, f0),
    row('Dégâts', s.damage * s.pellets * (1 + s.damagePct), o ? o.damage * o.pellets * (1 + o.damagePct) : null, f1),
    row('Cadence', s.fireRate, o ? o.fireRate : null, f1),
  ];
  if (s.magazine > 0 || (o && o.magazine > 0)) rows.push(row('Chargeur', s.magazine, o ? o.magazine : null, f0));
  if (s.magazine > 0) rows.push(row('Recharge (s)', s.reloadTime, o && o.magazine > 0 ? o.reloadTime : null, f1, false));
  rows.push(row('Critique', s.critChance, o ? o.critChance : null, pct));
  rows.push(row("Chance d'effet", s.statusChance, o ? o.statusChance : null, pct));
  return rows;
}

export function compareArmors(item: ArmorItem, other: ArmorItem | null): CompareRow[] {
  const sum = (a: ArmorItem | null) => {
    const acc: Record<string, number> = {};
    for (const m of armorModifiers(a)) acc[m.stat] = (acc[m.stat] ?? 0) + (m.add ?? 0) + (m.mult ? m.mult - 1 : 0);
    return acc;
  };
  const a = sum(item);
  const b = other ? sum(other) : null;
  const labels: Record<string, [string, (n: number) => string, boolean]> = {
    armor: ['Armure', f0, true],
    maxHp: ['PV max', f0, true],
    maxShield: ['Bouclier', f0, true],
    speed: ['Vitesse', pct, true],
    shieldRegenDelay: ['Délai bouclier (s)', f1, false],
    energyRegen: ['Énergie/s', f1, true],
    luck: ['Chance', f0, true],
    dashCooldown: ['Recharge dash (s)', (n) => n.toFixed(2), false],
  };
  const keys = new Set([...Object.keys(a), ...Object.keys(b ?? {})]);
  const rows: CompareRow[] = [];
  for (const k of keys) {
    const l = labels[k];
    if (!l) continue;
    rows.push(row(l[0], a[k] ?? 0, b ? b[k] ?? 0 : null, l[1], l[2]));
  }
  return rows;
}

export function compareItems(item: Item, other: Item | null): CompareRow[] {
  if (item.kind === 'weapon') return compareWeapons(item, other && other.kind === 'weapon' ? other : null);
  return compareArmors(item, other && other.kind === 'armor' ? other : null);
}
