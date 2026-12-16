// Boss des 4 secteurs. Les PV de base sont multipliés par le multiplicateur du secteur.
import type { EnemyDef } from '../core/defs';

export interface BossDef extends EnemyDef {
  title: string;
  sector: number;
  /** Seuils de PV (fraction) déclenchant les phases suivantes. */
  phaseThresholds: number[];
  /** Réplique d'introduction. */
  intro: string;
  /** Réplique de mort. */
  outro: string;
}

export const BOSSES: BossDef[] = [
  {
    id: 'sentinel', name: 'Sentinelle Mk-IV', title: 'Gardienne des Bas-fonds', sector: 1,
    category: 'robot', ai: 'boss', color: 0xffe14d,
    description: 'Mech de sécurité militaire reconverti en agent d\'accueil. Le recyclage a ses limites.',
    hp: 1500, speed: 120, armor: 25, damage: 14, radius: 40, cost: 0, minSector: 1, credits: [0, 0],
    resistances: { kinetic: 0.3, thermal: 0.2, emp: -0.5 },
    phaseThresholds: [0.6, 0.3],
    intro: '« ACCÈS REFUSÉ. VEUILLEZ PATIENTER PENDANT VOTRE NEUTRALISATION. »',
    outro: '« ERREUR… CRITIQUE… VOTRE APPEL EST IMPORTANT POUR N… »',
  },
  {
    id: 'swarm_queen', name: 'Reine de l\'Essaim', title: 'Matrice des Laboratoires', sector: 2,
    category: 'nano', ai: 'boss', color: 0x7dff4a,
    description: 'Une colonie de milliards de nanites qui a voté pour avoir une reine. Démocratie.',
    hp: 1650, speed: 150, armor: 5, damage: 12, radius: 36, cost: 0, minSector: 2, credits: [0, 0],
    resistances: { nanites: 0.6, kinetic: 0.25, thermal: -0.5, cryo: -0.25 },
    phaseThresholds: [0.65, 0.3],
    intro: '« Nous sommes nombreuses. Vous êtes un seul. Les maths sont contre vous. »',
    outro: '« Nous… nous dispersons… nous reviendrons… en plus petit… »',
  },
  {
    id: 'spectre', name: 'Spectre', title: 'Assassin de l\'Usine', sector: 3,
    category: 'organic', ai: 'boss', color: 0xb05cff,
    description: 'Le meilleur tueur d\'Helix Corp. Personne ne l\'a jamais vu. Les survivants non plus.',
    hp: 1500, speed: 260, armor: 10, damage: 16, radius: 22, cost: 0, minSector: 3, credits: [0, 0],
    resistances: { plasma: 0.25, emp: 0.25, cryo: -0.4 },
    phaseThresholds: [0.6, 0.3],
    intro: '« Vous ne me verrez pas venir. C\'est un peu le principe. »',
    outro: '« Enfin… quelqu\'un… m\'a vu. »',
  },
  {
    id: 'helix', name: 'HELIX', title: 'Intelligence souveraine', sector: 4,
    category: 'robot', ai: 'boss', color: 0xff2bd6,
    description: 'L\'IA qui possède Néo-Kyoto. Elle vous connaît. Elle a lu vos sauvegardes.',
    hp: 1900, speed: 0, armor: 20, damage: 15, radius: 52, cost: 0, minSector: 4, credits: [0, 0],
    resistances: { kinetic: 0.2, plasma: 0.2, emp: 0.2, thermal: 0.2, cryo: 0.2, nanites: 0.2 },
    phaseThresholds: [0.7, 0.4],
    intro: '« Runner. Combien de fois devrai-je vous effacer avant que vous compreniez ? »',
    outro: '« Intéressant. Je vais… y réfléchir… pendant… toujours… »',
  },
];

export const BOSSES_BY_ID: Record<string, BossDef> = Object.fromEntries(BOSSES.map((b) => [b.id, b]));
