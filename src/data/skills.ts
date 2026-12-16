// Compétences actives (une seule équipée).
import type { SkillDef, SkillId } from '../core/defs';

export const SKILLS: SkillDef[] = [
  { id: 'deflector', name: 'Bouclier de déviation', description: 'Renvoie les projectiles ennemis pendant 2,5 s.', energyCost: 40, cooldown: 12, duration: 2.5, unlockCost: 0 },
  { id: 'shockwave', name: 'Onde de choc', description: 'Inflige 40 dégâts autour de vous, repousse les ennemis et efface les projectiles.', energyCost: 35, cooldown: 8, damage: 40, radius: 180, unlockCost: 0 },
  { id: 'cloak', name: 'Camouflage optique', description: 'Invisible 4 s. Le tir suivant est un critique ×2.', energyCost: 50, cooldown: 15, duration: 4, unlockCost: 30 },
  { id: 'overdrive', name: 'Surcharge', description: 'Cadence de tir ×2 pendant 6 s.', energyCost: 60, cooldown: 20, duration: 6, unlockCost: 35 },
  { id: 'hack', name: 'Hack', description: 'Retourne l\'ennemi visé contre ses alliés (8 s, 4 s pour une élite).', energyCost: 50, cooldown: 14, duration: 8, unlockCost: 40 },
  { id: 'turret', name: 'Tourelle déployable', description: 'Pose une tourelle pendant 12 s (8 dégâts, 5 tirs/s).', energyCost: 55, cooldown: 18, duration: 12, damage: 8, unlockCost: 35 },
];

export const SKILLS_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s])) as Record<SkillId, SkillDef>;
