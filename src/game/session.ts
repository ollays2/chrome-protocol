// Session de jeu : sauvegarde méta chargée, run en cours, options de debug.
import type { RunState } from '../core/run/runState';

export interface DebugFlags {
  enabled: boolean;
  invincible: boolean;
  infiniteCores: boolean;
  showHitboxes: boolean;
  seed: string | null;
  oneShot: boolean;
}

function readDebug(): DebugFlags {
  const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  const enabled = params.has('debug');
  return {
    enabled,
    invincible: enabled && params.has('god'),
    infiniteCores: enabled && params.has('cores'),
    showHitboxes: enabled && params.has('hitbox'),
    seed: params.get('seed'),
    oneShot: false,
  };
}

export const session: { run: RunState | null; debug: DebugFlags } = {
  run: null,
  debug: readDebug(),
};
