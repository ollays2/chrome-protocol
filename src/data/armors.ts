// Armures de combat : armure de base (avant rareté) et affixe garanti éventuel.

export interface ArmorDef {
  id: string;
  name: string;
  description: string;
  armor: number;
  /** Affixe toujours présent (id d'affixe d'armure) avec sa valeur. */
  implicit?: { id: string; value: number };
}

export const ARMORS: ArmorDef[] = [
  { id: 'ballistic_vest', name: 'Gilet balistique', description: 'Classique, lourd, rassurant.', armor: 12 },
  { id: 'light_exo', name: 'Exo-squelette léger', description: 'Pour ceux qui préfèrent esquiver.', armor: 6, implicit: { id: 'a_speed', value: 0.06 } },
  { id: 'heavy_carapace', name: 'Carapace lourde', description: 'Un char d\'assaut qui marche.', armor: 22, implicit: { id: 'a_hp', value: 15 } },
  { id: 'reactive_coat', name: 'Manteau réactif', description: 'Le bouclier revient plus vite.', armor: 8, implicit: { id: 'a_regen', value: 0.6 } },
  { id: 'netrunner_suit', name: 'Combinaison de netrunner', description: 'Conduit l\'énergie mieux que la chair.', armor: 5, implicit: { id: 'a_energy', value: 2.5 } },
];

export const ARMORS_BY_ID: Record<string, ArmorDef> = Object.fromEntries(ARMORS.map((a) => [a.id, a]));

/** Bonus d'armure par secteur de découverte (tier). */
export const ARMOR_PER_TIER = 4;
