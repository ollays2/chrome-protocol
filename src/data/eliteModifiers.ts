// Modificateurs des élites (tirés aléatoirement).

export interface EliteModDef {
  id: string;
  name: string;
  description: string;
  color: number;
  hpMult?: number;
  armorAdd?: number;
  speedMult?: number;
  attackRateMult?: number;
  /** Bouclier = fraction des PV max, régénéré après `shieldDelay` s. */
  shieldFraction?: number;
  shieldDelay?: number;
  explodeOnDeath?: { radius: number; delay: number; damageMult: number };
  summon?: { enemyId: string; count: number; interval: number };
}

export const ELITE_HP_MULT = 2.5;
export const ELITE_CORES = 3;

export const ELITE_MODIFIERS: EliteModDef[] = [
  { id: 'armored', name: 'Blindé', description: '+60 armure, +50 % PV', color: 0xffe14d, hpMult: 1.5, armorAdd: 60 },
  { id: 'fast', name: 'Rapide', description: '+40 % vitesse, +30 % cadence', color: 0x00f0ff, speedMult: 1.4, attackRateMult: 1.3 },
  { id: 'volatile', name: 'Explosif', description: 'Explose à sa mort', color: 0xff3b3b, explodeOnDeath: { radius: 110, delay: 0.8, damageMult: 2 } },
  { id: 'shielded', name: 'Bouclier régénérant', description: 'Bouclier de 50 % des PV', color: 0x48c8ff, shieldFraction: 0.5, shieldDelay: 2 },
  { id: 'summoner', name: 'Invocateur', description: 'Appelle des drones', color: 0xff2bd6, summon: { enemyId: 'security_drone', count: 2, interval: 6 } },
];

export const ELITE_BY_ID: Record<string, EliteModDef> = Object.fromEntries(ELITE_MODIFIERS.map((m) => [m.id, m]));
