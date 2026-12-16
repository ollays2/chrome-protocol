// Effets de statut : brûlure, froid/gel, nanites, étourdissement EMP.
// Logique pure : la scène appelle tickStatus() chaque frame et applique les dégâts renvoyés.
import type { DamageType } from '../types';

export const STATUS_RULES = {
  burn: { ratio: 0.3, duration: 3, maxStacks: 3 },
  cryo: { slowPerStack: 0.08, freezeAt: 5, freezeDuration: 1.5, immunity: 3, decay: 2.5, bossMaxSlow: 0.25 },
  nanites: { ratio: 0.4, duration: 4, spreadInterval: 1, spreadRadius: 120 },
  empStun: { duration: 0.3 },
} as const;

export interface DotStack {
  dps: number;
  remaining: number;
}

export interface StatusState {
  burns: DotStack[];
  nanites: DotStack | null;
  cryoStacks: number;
  /** Temps avant la perte d'une charge de froid. */
  cryoDecay: number;
  frozen: number;
  freezeImmunity: number;
  stunned: number;
  /** Accumulateur pour la propagation des nanites. */
  spreadTimer: number;
  /** Fraction de dégâts accumulée (pour n'appliquer que des entiers). */
  carry: Partial<Record<DamageType, number>>;
}

export function createStatusState(): StatusState {
  return { burns: [], nanites: null, cryoStacks: 0, cryoDecay: 0, frozen: 0, freezeImmunity: 0, stunned: 0, spreadTimer: 0, carry: {} };
}

export interface ApplyOptions {
  isBoss?: boolean;
  isRobot?: boolean;
  /** Nombre de charges de froid ajoutées (défaut 1). */
  cryoStacks?: number;
  /** Charges illimitées pour les nanites (synergie Contagion). */
  unlimitedNanites?: boolean;
}

export type StatusEvent = 'frozen' | 'stunned' | null;

/**
 * Applique l'effet associé au type de dégâts.
 * `hitDamage` sert de base aux dégâts sur la durée.
 */
export function applyStatus(state: StatusState, type: DamageType, hitDamage: number, opts: ApplyOptions = {}): StatusEvent {
  switch (type) {
    case 'thermal': {
      const r = STATUS_RULES.burn;
      const stack = { dps: (hitDamage * r.ratio) / r.duration, remaining: r.duration };
      if (state.burns.length < r.maxStacks) state.burns.push(stack);
      else {
        // Remplace la pile la plus faible
        let weakest = 0;
        for (let i = 1; i < state.burns.length; i++) if (state.burns[i].dps < state.burns[weakest].dps) weakest = i;
        if (state.burns[weakest].dps <= stack.dps) state.burns[weakest] = stack;
        else state.burns[weakest].remaining = r.duration;
      }
      return null;
    }
    case 'cryo': {
      const r = STATUS_RULES.cryo;
      if (state.frozen > 0) return null;
      state.cryoStacks = Math.min(r.freezeAt, state.cryoStacks + (opts.cryoStacks ?? 1));
      state.cryoDecay = r.decay;
      if (state.cryoStacks >= r.freezeAt && !opts.isBoss && state.freezeImmunity <= 0) {
        state.frozen = r.freezeDuration;
        state.cryoStacks = 0;
        return 'frozen';
      }
      return null;
    }
    case 'nanites': {
      const r = STATUS_RULES.nanites;
      const dps = (hitDamage * r.ratio) / r.duration;
      if (state.nanites && opts.unlimitedNanites) state.nanites = { dps: state.nanites.dps + dps, remaining: r.duration };
      else if (!state.nanites || state.nanites.dps <= dps) state.nanites = { dps, remaining: r.duration };
      else state.nanites.remaining = r.duration;
      return null;
    }
    case 'emp': {
      if (opts.isRobot && !opts.isBoss) {
        state.stunned = Math.max(state.stunned, STATUS_RULES.empStun.duration);
        return 'stunned';
      }
      return null;
    }
    default:
      return null;
  }
}

export interface TickResult {
  /** Dégâts entiers à appliquer ce tick, par type. */
  damage: Partial<Record<DamageType, number>>;
  /** Vrai quand les nanites doivent se propager ce tick. */
  spread: boolean;
  /** Dégâts/s des nanites à transmettre lors de la propagation. */
  naniteDps: number;
}

export function tickStatus(state: StatusState, dt: number): TickResult {
  const out: TickResult = { damage: {}, spread: false, naniteDps: 0 };
  const addDmg = (type: DamageType, amount: number) => {
    const total = (state.carry[type] ?? 0) + amount;
    const whole = Math.floor(total + 1e-6);
    state.carry[type] = Math.max(0, total - whole);
    if (whole > 0) out.damage[type] = (out.damage[type] ?? 0) + whole;
  };

  for (const b of state.burns) {
    const t = Math.min(dt, b.remaining);
    addDmg('thermal', b.dps * t);
    b.remaining -= dt;
  }
  state.burns = state.burns.filter((b) => b.remaining > 0);

  if (state.nanites) {
    const t = Math.min(dt, state.nanites.remaining);
    addDmg('nanites', state.nanites.dps * t);
    state.nanites.remaining -= dt;
    state.spreadTimer += dt;
    if (state.spreadTimer >= STATUS_RULES.nanites.spreadInterval) {
      state.spreadTimer = 0;
      out.spread = true;
      out.naniteDps = state.nanites.dps;
    }
    if (state.nanites.remaining <= 0) state.nanites = null;
  }

  if (state.frozen > 0) {
    state.frozen -= dt;
    if (state.frozen <= 0) {
      state.frozen = 0;
      state.freezeImmunity = STATUS_RULES.cryo.immunity;
    }
  } else if (state.freezeImmunity > 0) state.freezeImmunity -= dt;

  if (state.cryoStacks > 0) {
    state.cryoDecay -= dt;
    if (state.cryoDecay <= 0) {
      state.cryoStacks--;
      state.cryoDecay = STATUS_RULES.cryo.decay;
    }
  }
  if (state.stunned > 0) state.stunned = Math.max(0, state.stunned - dt);
  return out;
}

/** Multiplicateur de vitesse de déplacement/action (0 si gelé ou étourdi). */
export function speedMultiplier(state: StatusState, isBoss = false): number {
  if (state.frozen > 0 || state.stunned > 0) return 0;
  const r = STATUS_RULES.cryo;
  let slow = state.cryoStacks * r.slowPerStack;
  if (isBoss) slow = Math.min(slow, r.bossMaxSlow);
  return 1 - slow;
}

/** Applique une pile de nanites transmise par propagation (dps direct). */
export function receiveNaniteSpread(state: StatusState, dps: number): void {
  const d = STATUS_RULES.nanites.duration;
  if (!state.nanites || state.nanites.dps < dps) state.nanites = { dps, remaining: d };
}

export function hasAnyStatus(state: StatusState): boolean {
  return state.burns.length > 0 || state.nanites !== null || state.cryoStacks > 0 || state.frozen > 0 || state.stunned > 0;
}
