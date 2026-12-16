# CHROME PROTOCOL

Roguelite d'action en vue de dessus pour navigateur. Néo-Kyoto, 2187 : un Runner gravit les 4 secteurs
de la Spire d'Helix Corp pour détruire l'IA HELIX. À chaque mort, sa conscience est transférée dans un
nouveau corps, à la Clinique du Dr Vasquez.

- Vite + TypeScript + Phaser 3 (physique arcade).
- Tous les graphismes sont générés en code (formes vectorielles néon) et tous les sons sont synthétisés
  avec la Web Audio API : aucun fichier externe.
- Aucun serveur : le jeu se déploie en statique (GitHub Pages) et sauvegarde dans `localStorage`.

## Lancer le jeu

```bash
npm install
```

```bash
npm run dev
```

Ouvrez ensuite l'adresse affichée (par défaut http://localhost:5173).

| Commande | Effet |
| --- | --- |
| `npm run dev` | serveur de développement avec rechargement à chaud |
| `npm run build` | vérification TypeScript puis build statique dans `dist/` |
| `npm run preview` | sert le build de `dist/` |
| `npm test` | tests Vitest |

### Contrôles

| Action | Clavier / souris | Manette |
| --- | --- | --- |
| Se déplacer | ZQSD (AZERTY), WASD (QWERTY) ou flèches | stick gauche |
| Viser / tirer | souris, clic gauche | stick droit, gâchette droite |
| Arme secondaire | clic droit | gâchette gauche |
| Dash (invulnérable) | Espace ou Maj gauche | A ou LB |
| Compétence | E | B ou RB |
| Interagir / ramasser | F | X |
| Échanger les armes | R (ou A en AZERTY, Q en QWERTY) | Y |
| Pause (résumé du build) | Échap ou P | Start |

Les touches suivent la **position physique** (`KeyboardEvent.code`) : ZQSD sur AZERTY et WASD sur
QWERTY sont les mêmes touches. Les menus se pilotent à la souris ; la manette est prise en charge en
combat.

### Mode debug

Ajoutez `?debug` à l'URL. Options combinables :

| Paramètre | Effet |
| --- | --- |
| `god` | invincible |
| `cores` | Noyaux infinis |
| `hitbox` | affiche les zones de collision |
| `seed=XYZ` | impose la seed de la run |
| `room=combat\|elite\|boss\|calm&sector=N` | ouvre directement une salle |

Exemple : `?debug&god&room=boss&sector=4`.

En mode debug, le panneau **Paramètres** contient aussi :

- invincibilité ;
- un coup = un mort ;
- +1000 Noyaux ;
- choix de la seed ;
- téléportation au boss de chaque secteur.

La console expose `game`, `session` et `RunController`.

## Structure du projet

```
src/
  theme.ts              palette (cyan #00F0FF, magenta #FF2BD6, violet, orange danger), polices
  main.ts               configuration Phaser, liste des scènes
  core/                 LOGIQUE PURE (aucune dépendance à Phaser, testée avec Vitest)
    rng.ts              RNG à seed (sfc32) + sous-flux dérivés : runs rejouables, défi du jour
    types.ts, defs.ts   types partagés et formes des fichiers de données
    stats/              statistiques du joueur, rendements décroissants (armure, chance)
    combat/             formule de dégâts, statuts (brûlure, gel, nanites, EMP)
    loot/               raretés, affixes, objets, comparaison
    implants/           implants, niveaux Mk, synergies
    economy/            marchand, atelier (amélioration, relance, recyclage)
    map/                génération des salles, des vagues et de la carte de secteur
    meta/               méta-progression (Clinique), niveaux d'alerte, Noyaux
    run/                état d'une run, création depuis la méta
    save/               sauvegarde, versions, migrations, export/import base64
  data/                 CONTENU (fichiers TypeScript typés)
    weapons.ts  enemies.ts  bosses.ts  implants.ts  affixes.ts  armors.ts  skills.ts
    specials.ts rarities.ts sectors.ts eliteModifiers.ts events.ts metaUpgrades.ts roomTemplates.ts
  game/                 COUCHE PHASER
    RunController.ts    orchestre la run : carte, salles, récompenses, fin de run
    entities/           joueur, ennemis, IA, projectiles, alliés
    weapons/ skills/    comportements des armes, effets spéciaux, compétences
    bosses/             scripts des 4 boss
    implants/effects.ts effets actifs des implants et des synergies
    systems/            arène (murs, couvertures, pièges, champ de flux), butin au sol
    fx/ audio/ render/  effets visuels, sons synthétisés, textures générées
    ui/                 boutons, cartes d'objets et d'implants, listes
  scenes/               Menu → Clinique (Hub) → Carte → Salle (+ HUD) → Fin de run → Clinique
tests/                  Vitest
```

Flux des scènes :

1. **Menu.**
2. **Hub** (Clinique) : méta-progression.
3. **Map** : choix du nœud suivant.
4. Le nœud choisi ouvre l'une de ces scènes :
   - **Room** (combat, élite, boss, coffre) avec le **HUD** ;
   - **Shop** (marchand) ;
   - **Workshop** (atelier) ;
   - **Event** (événement).
5. Après chaque salle nettoyée, **Implant** (choix 1 parmi 3), puis retour à la carte.
6. Après le boss : secteur suivant, ou **End** (écran de fin).
7. **End** ramène au **Hub**.

La run est sauvegardée à chaque retour sur la carte (donc entre les salles). Quitter en pleine salle
reprend avant cette salle.

## Formules principales

### Dégâts

Voir `src/core/combat/damage.ts`, testé dans `tests/damage.test.ts` :

```
brut     = base × (1 + 0,08 × niveau) × (1 + Σ bonus additifs) × Π multiplicateurs
critique = brut × dégâtsCrit (si tirage < chanceCrit)
aprèsRés = critique × (1 − résistance[type])   (résistance bornée à [−1 ; 0,9])
bouclier absorbe d'abord (EMP ×2,5 contre les boucliers)
final    = max(1, arrondi(reste × 100 / (100 + armure)))
```

### Chance

Le facteur de chance vaut `L / (L + 100)`, avec un rendement décroissant. Il augmente le poids des
raretés élevées : `poids × (1 + facteur × échelle de rareté)`. Chaque secteur ajoute +15 de chance au
butin.

### Augmentations de la Clinique

- Le niveau *n* rapporte 80 % du niveau précédent.
- Le coût du niveau *n* vaut `base × croissance^(n−1)`.

### Noyaux

- Crédits gagnés pendant la run :
  - fin de secteur : 10 / 15 / 20 / 30 ;
  - élites : +3 ;
  - événements.
- Bonus de victoire : ×1,5.
- Bonus d'alerte : +15 % par niveau d'alerte.

## Ajouter du contenu

### Une arme

1. Ajoutez une entrée dans `src/data/weapons.ts` (forme : `WeaponDef` dans `src/core/defs.ts`) :

   ```ts
   {
     id: 'ion_carbine', name: 'Carabine ionique', type: 'emp', behavior: 'projectile',
     description: 'Courte description, de préférence drôle.',
     damage: 14, fireRate: 3, magazine: 20, reloadTime: 1.3, projectileSpeed: 1000, spread: 3,
     statusChance: 0.15, unlockCost: 40, // 0 = disponible dès le départ, sinon prix à l'Arsenal
   },
   ```

2. Choisissez un `behavior` existant : `projectile`, `spread`, `charge`, `melee`, `chain`, `grenade`,
   `stream` ou `drone`. Pour un comportement inédit, ajoutez une fonction dans
   `src/game/weapons/behaviors.ts` (table `BEHAVIORS`).
3. Optionnel : ajoutez un effet légendaire dans `src/data/specials.ts`
   (`kind: 'legendary', weaponId: 'ion_carbine'`). Implémentez-le soit dans
   `src/core/loot/weaponStats.ts` (effet purement statistique), soit dans
   `src/game/weapons/specials.ts` (effet en jeu).

L'arme apparaît alors dans le butin, au marchand, à l'Arsenal et au Codex.

### Un ennemi

1. Ajoutez une entrée dans `src/data/enemies.ts` (`EnemyDef`) : PV, vitesse, armure, dégâts,
   résistances, coût dans le budget des vagues, secteur minimal, crédits.
2. Dessinez sa texture `enemy_<id>` dans `src/game/render/textures.ts` (fonctions `neonPoly`,
   `neonCircle`, `softDot`).
3. Réutilisez une IA existante (`ai: 'soldier'`, etc.) ou écrivez-en une dans
   `src/game/entities/ai.ts` et ajoutez-la à `AI_TABLE`. Règle d'or : **toute attaque est signalée**
   avant de frapper (`w.telegraph`).
4. Donnez-lui un poids dans `enemyWeights` du ou des secteurs voulus (`src/data/sectors.ts`).

### Un implant

1. Ajoutez une entrée dans `src/data/implants.ts` :

   ```ts
   { id: 'cryo_lens', name: 'Lentille cryogénique', tags: ['cryo', 'crit'],
     description: '+15 % dégâts cryo, +5 % critique',
     mods: [{ stat: 'typeDamage.cryo', add: 0.15 }, { stat: 'critChance', add: 0.05 }] },
   ```

2. Les tags comptent pour les synergies : 3 implants partageant un tag activent la synergie
   (`SYNERGIES`).
3. Pour un effet non statistique, ajoutez un identifiant à `ImplantEffect`, puis gérez-le dans
   `src/game/implants/effects.ts` (événements du bus : `enemyKilled`, `enemyHit`, `playerDash`,
   `roomCleared`, etc.).
4. `pack: 'cryo'` réserve l'implant à un paquet de l'Arsenal.

Les tests de contenu (`tests/content.test.ts`) vérifient la cohérence de base des données.

## Sauvegarde

- `localStorage` :
  - `chrome-protocol/meta` : méta-progression, versionnée ;
  - `chrome-protocol/run` : run en cours ;
  - `chrome-protocol/settings` : paramètres.
- Chaque version de la méta a une migration dans `MIGRATIONS` (`src/core/save/save.ts`). La migration
  v1 → v2 est testée.
- **Exporter / Importer** à la Clinique : code `CP1.<somme de contrôle>.<base64>`.

## Accessibilité

Le menu **Paramètres** propose :

- les volumes ;
- l'intensité du tremblement d'écran ;
- « Effets réduits » (moins de particules, pas de glitch) ;
- la suppression des flashs stroboscopiques ;
- les chiffres de dégâts.

`prefers-reduced-motion` active par défaut les effets réduits.

## Équilibrage (intentions)

- Première run : mort probable au secteur 2.
  - Les PV des ennemis sont multipliés par 1 / 1,6 / 2,4 / 3,4 selon le secteur.
  - Leurs dégâts sont multipliés par 1 / 1,3 / 1,6 / 2.
- Première victoire visée après 8 à 12 runs :
  - une run rapporte environ 15 à 40 Noyaux ;
  - les premiers niveaux des augmentations coûtent 8 à 12 Noyaux ;
  - les 4 premiers niveaux donnent environ 66 % du gain total.
- L'adresse prime sur les statistiques :
  - toutes les attaques sont signalées ;
  - le dash rend invulnérable ;
  - les gains méta ont un rendement décroissant.

## Déploiement (GitHub Pages)

Le workflow `.github/workflows/deploy.yml` construit le jeu et le publie sur GitHub Pages à chaque push
sur `main`. Dans le dépôt GitHub, réglez **Settings → Pages → Source** sur **GitHub Actions**.
`vite.config.ts` utilise `base: './'`, donc le build fonctionne dans n'importe quel sous-dossier.
