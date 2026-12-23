# Flip 7

Le jeu de cartes **Flip 7**, en local, sans compte ni serveur. C'est une PWA : une fois chargée, elle fonctionne hors ligne et s'installe sur l'écran d'accueil de l'iPad ou de l'iPhone.

## Jouer

Deux modes (menu) :

- **Contre l'ordi** : toi + 1 à 5 ordis, sur l'appareil, sans compte ni réseau (marche hors ligne).
- **En ligne** : 2 humains maximum, **chacun sur son appareil** (iPhone, iPad, téléphone Android…), les ordis complètent la table (0 à 4). Il faut le compte du foyer (même connexion que Plan du jour et Mon Compte).
  1. Le premier joueur choisit « En ligne », se connecte, règle les ordis et l'objectif, puis **Créer une partie** : un code à 4 lettres s'affiche.
  2. Le second choisit « En ligne », se connecte, tape le code et **Rejoindre**.
  3. Chacun ne voit les boutons *Piocher / Rester* que pendant son tour. La partie se reprend depuis le menu (« Parties en cours »), même après avoir fermé l'app.

Objectif réglable : 100, 200 (défaut) ou 300 points.

## Règles implémentées

- Paquet de 94 cartes : numéros 0 à 12 (autant d'exemplaires que la valeur, un seul 0), +2 / +4 / +6 / +8 / +10, ×2, 3 Gel, 3 Triple pioche, 3 Seconde chance.
- Piocher ou rester ; un doublon fait sauter (0 point), sauf avec une Seconde chance.
- **Gel** et **Triple pioche** visent un joueur actif au choix, soi-même compris. Pendant une Triple pioche, les Gel / Triple pioche tirés sont résolus après les trois cartes.
- **Flip 7** : 7 numéros différents = +15 points, la manche s'arrête, tous les joueurs non sautés marquent leur main.
- Le ×2 double les numéros, les bonus +N s'ajoutent ensuite.
- Fin de partie à la fin de la manche où quelqu'un atteint l'objectif ; égalité en tête = manche supplémentaire.

## Mode Vengeance

Bouton « Vengeance » du menu : une version plus agressive, avec ses propres cartes (malus, vols, échanges) et ses trois niveaux d'ordinateur. Solo, en ligne à deux et plateau iPad. Trois joueurs au minimum : à deux humains, il faut au moins un ordinateur. Option « Brutale » dans l'accueil du mode. Le détail des règles est dans l'application. Égalité en tête : manche supplémentaire.

## Installer sur iPad / iPhone

1. Ouvrir l'adresse du jeu dans Safari.
2. Bouton Partager → **Sur l'écran d'accueil**.

## Mise en ligne (GitHub Pages)

Dépôt → Settings → Pages → Source : *Deploy from a branch*, branche `main`, dossier `/ (root)`.
L'adresse sera `https://<utilisateur>.github.io/Flip7/`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `engine.js` | Règles et ordinateur, sans DOM (testable sous Node) ; points de reprise pour le jeu en ligne |
| `app.js` | Interface (solo + en ligne) |
| `en-ligne.js` | Brique commune « parties entre appareils » (Supabase), identique dans tous les jeux |
| `style.css` | Mise en page |
| `vengeance/` | Mode Vengeance : page, moteur (`jeu.js`) et affichage (`vue.js`) séparés |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA |

Pour qu'une mise à jour arrive hors ligne, incrémenter `VERSION` dans `sw.js` et `APP_VERSION` dans `app.js` (la version s'affiche en bas du menu).

## Tests

```
node tests/engine.test.js                      # moteur
node --test tests/vengeance/moteur.test.js     # moteur du mode Vengeance
python3 tests/vengeance/solo.py                # parcours solo Vengeance
python3 tests/vengeance/en_ligne.py            # Vengeance à deux appareils
PYTHONDONTWRITEBYTECODE=1 python3 tests/e2e/en_ligne.py   # deux appareils simulés + faux Supabase (Playwright)
```

Voir `ARCHITECTURE.md` et `CARNET_DE_BORD.md`.


## Licence

Tous droits réservés © Maximeavril1869. Code publié pour consultation uniquement ; toute réutilisation exige l'autorisation écrite de l'auteur. Voir le fichier `LICENSE`.
