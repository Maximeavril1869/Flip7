# Carnet de bord — Flip 7

## Version 1
- PWA locale : 2 à 6 joueurs, modes « face à face » et « passe-passe », ordis.

## Version 2 — mode En ligne (13/11/2026)
- Modes face à face et passe-passe **supprimés**, remplacés par : *Contre l'ordi* (1 humain) et *En ligne* (2 humains max, un appareil chacun, ordis en complément).
- Moteur : points de reprise (`deal` / `turn` / `end`), `snapshot` / `fromSnapshot`, `scoreOf` exporté.
- En ligne : hôte = moteur + ordis, invité = réponses (`ask` / `reply`), reprise de l'hôte depuis `cp`, bandeau hors ligne, liste « Parties en cours ».
- Service worker : plus de cache des requêtes cross-origin (corrige une coupure réseau masquée).
- `en-ligne.js` copié de Skyjo / 5 Rois / 6 qui prend (identique).
- Tests : moteur (6) + e2e deux appareils (30 vérifications) : connexion, adhésion, 3e compte refusé, boutons réservés au joueur dont c'est le tour, reprise hôte et invité, coupure réseau, partie complète, nouvelle partie, suppression, solo.
- Pas de plateau « affichage seul » pour Flip 7 (non demandé).
- À faire par le propriétaire : valider sur appareils réels (iPhone / iPad / Android).

## 2026-11-29 — 5 : nouvelle identité visuelle « Néon » (mode sombre)

- Palette D : fond #12081F, surfaces #231238 / #2E1A4A, bordures #3A2260, texte #F5EEFF, texte secondaire #B9A6D6, accent #FF3EA5.
- Polices : Avenir Next, titres Futura (polices système d'iOS, aucune police chargée depuis le réseau : l'app reste locale et hors ligne).
- Couleurs : `style.css` (variables `--bg`, `--panel`, `--accent`…).
- Les couleurs des cartes (familles de couleurs du jeu) ne changent pas.
- Vérifié par captures navigateur (390×844, mode sombre) : aucune erreur de script. Rendu réel sur iPhone / iPad Pro à valider par l'auteur.

## 2026-11-14 — Version 3 : en-tête sous la zone floutée d'iOS, cache
1. Alignement sur 5 Rois v15 (validé sur iPhone 16e) : barre d'état `apple-mobile-web-app-status-bar-style` = `default` ; marge haute 28 (ajoutée, il n'y en avait pas) px sous la zone sûre, pour que le titre sorte de la zone floutée d'iOS (~75 pt).
2. `APP_VERSION` 3, cache `flip7-v3`, `style.css` et scripts `?v=3` ; service worker passé de « cache d'abord » à « réseau d'abord sans cache HTTP, cache en secours » (une mise à jour est vue dès le lancement) ; test e2e : « Version 3 ».
3. Le réglage de barre d'état n'est lu qu'à l'installation : supprimer l'icône de l'écran d'accueil puis la rajouter depuis Safari.
4. Tests : moteur (6) + e2e en ligne (30) OK.

## 2026-11-14 — Version 4 : une ligne par joueur
1. Plateau : l'affichage en colonnes (2-3 joueurs côte à côte) est remplacé par une ligne par joueur sur toute la largeur ; nom, total, état et points de la manche en en-tête, cartes tirées en ligne dessous, boutons Piocher / Rester en bas du bloc du joueur concerné. Liste défilante au-delà de ce que l'écran peut contenir.
2. `app.js` : en-tête enveloppé dans `.zinfo` ; `style.css` : `.row.bottom` en colonne.
3. `APP_VERSION` 4, cache `flip7-v4`, scripts `?v=4`. Tests : moteur (6) + e2e en ligne (30) OK ; rendu vérifié par capture iPhone et iPad.

## 2026-12-23 — 6 : mode Vengeance et correction du cache

1. Nouveau mode « Vengeance » dans le dossier `vengeance/`, ouvert depuis le menu : solo, en ligne, plateau.
2. Cause : tous les jeux partagent la même adresse GitHub Pages, donc le même espace de caches. À l'activation, `sw.js` effaçait tous les caches sauf le sien, y compris ceux des autres applications, qui ne s'ouvraient alors plus hors ligne.
3. `sw.js` n'efface plus que les caches dont le nom commence par `flip7-v`.
4. `APP_VERSION` 6 (Flip 7 et Vengeance), cache `flip7-v6`, fichiers `?v=6`.
5. Tests : moteurs, parcours solo et en ligne du mode Vengeance, en ligne de Flip 7.

## 2026-12-26 — 7 : plus de zoom au double appui

- Correction : un double appui zoomait l’écran sur iPhone. `touch-action: manipulation` posé sur tous les éléments, et garde sur `touchend` (le second appui est rejoué en clic).
