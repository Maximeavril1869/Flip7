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

## 2026-11-14 — Version 3 : en-tête sous la zone floutée d'iOS, cache
1. Alignement sur 5 Rois v15 (validé sur iPhone 16e) : barre d'état `apple-mobile-web-app-status-bar-style` = `default` ; marge haute 28 (ajoutée, il n'y en avait pas) px sous la zone sûre, pour que le titre sorte de la zone floutée d'iOS (~75 pt).
2. `APP_VERSION` 3, cache `flip7-v3`, `style.css` et scripts `?v=3` ; service worker passé de « cache d'abord » à « réseau d'abord sans cache HTTP, cache en secours » (une mise à jour est vue dès le lancement) ; test e2e : « Version 3 ».
3. Le réglage de barre d'état n'est lu qu'à l'installation : supprimer l'icône de l'écran d'accueil puis la rajouter depuis Safari.
4. Tests : moteur (6) + e2e en ligne (30) OK.
