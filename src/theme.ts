// Thème visuel centralisé : toutes les couleurs du jeu passent par ici.
import type { DamageType } from './core/types';
import type { Rarity } from './core/types';

export const PALETTE = {
  bg: 0x05060d,
  bgPanel: 0x0b0e1c,
  grid: 0x141a33,
  cyan: 0x00f0ff,
  magenta: 0xff2bd6,
  violet: 0x8a5cff,
  orange: 0xff8a1f,
  danger: 0xff3b3b,
  yellow: 0xffe14d,
  green: 0x3dff8a,
  white: 0xeaf6ff,
  grey: 0x7a8199,
  shield: 0x48c8ff,
  hp: 0xff3d6e,
  energy: 0xffd23f,
} as const;

/** Convertit 0xRRGGBB en chaîne CSS. */
export function css(color: number): string {
  return '#' + color.toString(16).padStart(6, '0');
}

export const DAMAGE_COLORS: Record<DamageType, number> = {
  kinetic: 0xeaf6ff,
  plasma: 0xff2bd6,
  emp: 0x48c8ff,
  thermal: 0xff8a1f,
  cryo: 0x9ff3ff,
  nanites: 0x7dff4a,
};

export const DAMAGE_LABELS: Record<DamageType, string> = {
  kinetic: 'Cinétique',
  plasma: 'Plasma',
  emp: 'EMP',
  thermal: 'Thermique',
  cryo: 'Cryo',
  nanites: 'Nanites',
};

export const RARITY_COLORS: Record<Rarity, number> = {
  standard: 0x9aa0b4,
  advanced: 0x3dff8a,
  rare: 0x3d8bff,
  epic: 0xb05cff,
  legendary: 0xff8a1f,
  prototype: 0x00f0ff,
};

export const FONT = '"Consolas", "Courier New", monospace';
