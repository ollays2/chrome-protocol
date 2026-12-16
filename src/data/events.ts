// Événements narratifs (nœuds « Événement »). Les résultats sont déclaratifs.
import type { Rarity } from '../core/types';

export interface EventOutcome {
  text: string;
  credits?: number;
  scrap?: number;
  cores?: number;
  /** Fraction des PV max (négatif = dégâts). */
  hpPct?: number;
  maxHp?: number;
  item?: { rarity: Rarity; kind?: 'weapon' | 'armor' };
  implant?: boolean;
  /** Déclenche un combat (embuscade). */
  fight?: 'combat' | 'elite';
}

export interface EventChoice {
  label: string;
  /** Condition : crédits minimum. */
  costCredits?: number;
  /** Chance de succès (sinon `fail`). */
  chance?: number;
  success: EventOutcome;
  fail?: EventOutcome;
}

export interface EventDef {
  id: string;
  title: string;
  text: string;
  /** Secteurs où l'événement peut apparaître. */
  sectors?: number[];
  choices: EventChoice[];
}

export const EVENTS: EventDef[] = [
  {
    id: 'ripperdoc', title: 'Charcudoc clandestin',
    text: 'Une blouse tachée, un sourire inquiétant. « Je peux améliorer votre système nerveux. Garantie : aucune. »',
    choices: [
      { label: 'Payer 60 ₵ pour un implant', costCredits: 60, success: { text: 'L\'opération se passe étonnamment bien. Vous sentez tout. Vraiment tout.', credits: -60, implant: true } },
      { label: 'Opération gratuite (risqué)', chance: 0.55, success: { text: 'Gratuit et fonctionnel. Un miracle de la médecine de ruelle.', implant: true }, fail: { text: 'Il a oublié une pince à l\'intérieur. −20 % PV.', hpPct: -0.2 } },
      { label: 'Partir', success: { text: 'Vous gardez vos organes. Pour l\'instant.' } },
    ],
  },
  {
    id: 'vending', title: 'Distributeur piraté',
    text: 'Un distributeur de nouilles affiche « JACKPOT » en boucle. Quelqu\'un a laissé un câble branché.',
    choices: [
      { label: 'Secouer la machine', chance: 0.6, success: { text: 'Des crédits tombent en cascade.', credits: 45 }, fail: { text: 'La machine vous électrocute. Elle n\'aime pas qu\'on la touche.', hpPct: -0.12 } },
      { label: 'La démonter pour pièces', success: { text: 'Quelques composants récupérables.', scrap: 15 } },
    ],
  },
  {
    id: 'courier', title: 'Coursier blessé',
    text: 'Un coursier d\'Helix Corp agonise, une mallette chiffrée menottée au poignet. « Les codes... sont... »',
    choices: [
      { label: 'Forcer la mallette', chance: 0.5, success: { text: 'Une arme prototype de la Spire. Le coursier aurait voulu que vous l\'ayez. Probablement.', item: { rarity: 'rare', kind: 'weapon' } }, fail: { text: 'Alarme. Des renforts arrivent.', fight: 'combat' } },
      { label: 'Fouiller ses poches', success: { text: 'Quelques crédits et un ticket de métro périmé.', credits: 25 } },
    ],
  },
  {
    id: 'data_cache', title: 'Cache de données',
    text: 'Un terminal oublié contient des fragments de conscience sauvegardée. Les vôtres, peut-être.',
    choices: [
      { label: 'Télécharger (−15 % PV)', success: { text: 'Migraine atroce, mais les données sont précieuses.', hpPct: -0.15, cores: 4 } },
      { label: 'Recycler le terminal', success: { text: 'Le matériel vaut quelque chose.', scrap: 12 } },
    ],
  },
  {
    id: 'clinic', title: 'Poste de soins abandonné',
    text: 'Des bornes médicales encore alimentées. L\'une d\'elles clignote « MAINTENANCE REQUISE » depuis 2179.',
    choices: [
      { label: 'Se soigner', success: { text: 'Les nanites médicales font leur travail. Avec zèle.', hpPct: 0.35 } },
      { label: 'Renforcer son châssis', success: { text: 'Une plaque sous-cutanée supplémentaire. Ça gratte.', maxHp: 10, hpPct: 0.05 } },
    ],
  },
  {
    id: 'gang', title: 'Péage des Chromés',
    text: 'Un gang bloque le couloir. « Droit de passage : 50 crédits. Ou on vous démonte. »',
    choices: [
      { label: 'Payer 50 ₵', costCredits: 50, success: { text: 'Ils s\'écartent poliment. Le capitalisme a encore frappé.', credits: -50 } },
      { label: 'Refuser', success: { text: 'Mauvaise réponse. Ou excellente, selon le point de vue.', fight: 'elite' } },
    ],
  },
  {
    id: 'scrapyard', title: 'Casse automatisée',
    text: 'Un bras robotisé trie des pièces détachées avec une précision obsessionnelle.',
    choices: [
      { label: 'Voler des pièces', chance: 0.7, success: { text: 'Le bras ne remarque rien.', scrap: 25 }, fail: { text: 'Le bras remarque. Le bras n\'est pas content.', hpPct: -0.15, scrap: 10 } },
      { label: 'Échanger 30 ₵ contre une armure', costCredits: 30, success: { text: 'Une armure à peine rayée.', credits: -30, item: { rarity: 'advanced', kind: 'armor' } } },
    ],
  },
  {
    id: 'helix_whisper', title: 'Murmure d\'HELIX',
    text: '« Runner. Je peux vous offrir la paix. Une copie de vous, heureuse, dans une boucle parfaite. » Un écran affiche une offre.',
    sectors: [3, 4],
    choices: [
      { label: 'Accepter le « cadeau »', chance: 0.5, success: { text: 'Un cheval de Troie… que vous retournez contre lui. Arme volée.', item: { rarity: 'epic' } }, fail: { text: 'C\'était un piège. Évidemment.', hpPct: -0.25 } },
      { label: 'Débrancher l\'écran', success: { text: 'HELIX boude. Vous récupérez des données.', cores: 3 } },
    ],
  },
];
