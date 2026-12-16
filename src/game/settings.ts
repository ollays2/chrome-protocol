// Paramètres utilisateur (stockés à part de la sauvegarde de progression).
import type { KeyboardLayout } from './input/InputManager';

export interface Settings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  reducedEffects: boolean;
  screenShake: number;
  keyboardLayout: KeyboardLayout;
  showDamageNumbers: boolean;
  /** Remplace les flashs stroboscopiques (boss Spectre, HELIX) par un assombrissement doux. */
  noStrobe: boolean;
}

const KEY = 'chrome-protocol/settings';

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function defaults(): Settings {
  const reduced = typeof window !== 'undefined' && prefersReducedMotion();
  return {
    masterVolume: 0.7,
    sfxVolume: 0.8,
    musicVolume: 0.5,
    reducedEffects: reduced,
    screenShake: reduced ? 0 : 1,
    keyboardLayout: 'auto',
    showDamageNumbers: true,
    noStrobe: reduced,
  };
}

export const settings: Settings = defaults();

export function loadSettings(): void {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) Object.assign(settings, JSON.parse(raw));
  } catch {
    /* stockage indisponible : valeurs par défaut */
  }
}

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
